use super::{count, json, words, Value, VERSION};
use std::collections::HashMap;
pub fn run(docs: &[Value], out: &mut Value) {
    let mut window = crate::echo::Window::default();
    let by_chapter: HashMap<_, _> = out["chapters"]
        .as_array()
        .unwrap()
        .iter()
        .map(|c| (c["id"].as_str().unwrap(), &c["profile"]))
        .collect();
    let mut hits = vec![];
    let mut seen = HashMap::new();
    let mut sentences = 0;
    let mut comparable = 0;
    let mut titles = 0;
    for d in docs {
        let p = by_chapter[d["chapter"].as_str().unwrap()];
        let id = &d["id"];
        let text = d["text"].as_str().unwrap();
        let report = |criterion: &str,
                      passage: &str,
                      evidence: String,
                      missing: &str,
                      position: usize| {
            json!({"chapter":d["chapter"],"title":d["title"],"document":id,"sentence":position,"criterion":criterion,"passage":passage.chars().take(360).collect::<String>(),"truncated":passage.chars().count()>360,"evidence":evidence,"missing":missing,"state":"review","profile":p,"version":VERSION})
        };
        let title = d["title"].as_str().unwrap_or("").trim();
        if !title.is_empty() {
            titles += 1;
            hits.push(report(
                "title",
                text,
                format!("Titlu: {title}"),
                "Compară promisiunea cu dezvoltarea și finalul.",
                0,
            ));
        }
        let mut lengths = vec![];
        for (n, s) in text
            .split_inclusive(['.', '!', '?', '\n'])
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .enumerate()
        {
            let w = words(s);
            let len = w.len();
            if len == 0 {
                continue;
            }
            sentences += 1;
            lengths.push(len);
            if len >= 6 {
                comparable += 1;
                if let Some(prev) = seen.insert(w.join(" "), format!("{id} / {}", n + 1)) {
                    hits.push(report(
                        "repetition",
                        s,
                        format!("Aceeași secvență normalizată la {prev}"),
                        "Aport nou în context sau reluare intenționată?",
                        n + 1,
                    ));
                } else if let Some(pair) = window.compare(&w, s, d, n + 1) {
                    let check = if pair["checkPolarityOrNumber"] == true {
                        "Verifică numărul sau negația schimbată înainte de a compara sensul."
                    } else {
                        "Ce informație aduce formularea nouă? Verifică și schimbarea ordinii."
                    };
                    let mut hit = report(
                        "repetition",
                        s,
                        format!(
                            "{} din {} termeni distincți comuni ({}%)",
                            pair["shared"], pair["union"], pair["percent"]
                        ),
                        check,
                        n + 1,
                    );
                    hit["comparison"] = pair;
                    hits.push(hit);
                }
            }
            if len > p["sentenceWords"].as_u64().unwrap() as usize {
                hits.push(report(
                    "rhythm",
                    s,
                    format!("{len} cuvinte peste pragul de {}", p["sentenceWords"]),
                    "Verifică respirația frazei.",
                    n + 1,
                ));
            } else if lengths.len() >= 4 && lengths.iter().rev().take(4).all(|x| *x == len) {
                hits.push(report(
                    "rhythm",
                    s,
                    format!("4 segmente consecutive de {len} cuvinte"),
                    "Uniformitate intenționată?",
                    n + 1,
                ));
            }
            let (precision, support) = match p["language"].as_str() {
                Some("ro") => (
                    "acesta aceasta acest ceva cumva",
                    "întotdeauna niciodată toți toate demonstrează",
                ),
                Some("en") => ("this something somehow", "always never everyone proves"),
                _ => (
                    "acesta aceasta acest ceva cumva this something somehow",
                    "întotdeauna niciodată toți toate demonstrează always never everyone proves",
                ),
            };
            let vague = count(&w, precision);
            if vague > 0 {
                hits.push(report(
                    "precision",
                    s,
                    format!("{vague} marcaje potențial ambigue"),
                    "Verifică referentul în context.",
                    n + 1,
                ));
            }
            if s.contains('%') || count(&w, support) > 0 {
                hits.push(report(
                    "support",
                    s,
                    "Procent sau generalizare".into(),
                    "Verifică sursa, domeniul și cine vorbește.",
                    n + 1,
                ));
            }
        }
    }
    let mut probes = vec![];
    for (key, n, partial) in [
        ("title", titles, true),
        ("precision", sentences, true),
        ("repetition", comparable, true),
        ("rhythm", sentences, false),
        ("support", sentences, true),
    ] {
        probes.push(json!({"criterion":key,"status":if n==0{"not_applicable"}else if partial{"partial"}else{"ran"},"units":n,"signals":hits.iter().filter(|x|x["criterion"]==key).count()}));
    }
    out["coverage"] =
        json!({"documents":docs.len(),"segments":sentences,"titles":titles,"semanticReview":false});
    out["probes"] = json!(probes);
    out["findings"] = json!(hits);
}
