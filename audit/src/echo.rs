use serde_json::{json, Value};
use std::collections::{BTreeSet, VecDeque};

struct Segment {
    terms: BTreeSet<String>,
    passage: String,
    document: Value,
    title: Value,
    position: usize,
}
#[derive(Default)]
pub struct Window(VecDeque<Segment>);
impl Window {
    // Limit both work per comparison and retained text. Exact matches are handled separately.
    pub fn compare(
        &mut self,
        words: &[String],
        text: &str,
        doc: &Value,
        n: usize,
    ) -> Option<Value> {
        if !(6..=100).contains(&words.len()) {
            return None;
        }
        let terms: BTreeSet<_> = words.iter().cloned().collect();
        if terms.len() < 6 {
            return None;
        }
        let best = self
            .0
            .iter()
            .filter_map(|prev| {
                let shared = terms.intersection(&prev.terms).count();
                let union = terms.len() + prev.terms.len() - shared;
                let score = 100 * shared / union;
                (score >= 70 && shared >= 6).then_some((score, shared, union, prev))
            })
            .max_by_key(|x| x.0)
            .map(|(score, shared, union, prev)| {
                let added: Vec<_> = terms.difference(&prev.terms).collect();
                let removed: Vec<_> = prev.terms.difference(&terms).collect();
                let sensitive = added.iter().chain(&removed).any(|s| {
                    s.chars().any(char::is_numeric)
                        || matches!(
                            s.as_str(),
                            "nu" | "nici"
                                | "fără"
                                | "niciodată"
                                | "not"
                                | "never"
                                | "no"
                                | "without"
                        )
                });
                json!({
                    "previous":prev.passage, "document":prev.document, "title":prev.title,
                    "sentence":prev.position, "shared":shared, "union":union, "percent":score,
                    "added":added, "removed":removed, "checkPolarityOrNumber":sensitive
                })
            });
        if self.0.len() == 48 {
            self.0.pop_front();
        }
        self.0.push_back(Segment {
            terms,
            passage: text.chars().take(360).collect(),
            document: doc["id"].clone(),
            title: doc["title"].clone(),
            position: n,
        });
        best
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn compare(a: &str, b: &str) -> Option<Value> {
        let doc = json!({"id":"a","title":"Test"});
        let mut w = Window::default();
        w.compare(&crate::words(a), a, &doc, 1);
        w.compare(&crate::words(b), b, &doc, 2)
    }
    #[test]
    fn negation_needs_reading() {
        let hit = compare(
            "Ea poate vedea muntele din camera de sus",
            "Ea nu poate vedea muntele din camera de sus",
        )
        .unwrap();
        assert_eq!(hit["added"], json!(["nu"]));
        assert_eq!(hit["checkPolarityOrNumber"], true);
    }
    #[test]
    fn changed_roles_are_only_a_cue() {
        let hit = compare(
            "Maria a văzut pe Ana la teatru",
            "Ana a văzut pe Maria la teatru",
        )
        .unwrap();
        assert_eq!(hit["percent"], 100);
        assert_eq!(hit["added"], json!([]));
        assert_eq!(hit["checkPolarityOrNumber"], false);
    }
    #[test]
    fn common_fragments_are_insufficient() {
        assert!(compare(
            "În acea zi s-a întors acasă",
            "În acea zi s-a schimbat guvernul"
        )
        .is_none());
    }
}
