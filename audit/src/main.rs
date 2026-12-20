use serde_json::{json, Value};
mod echo;
mod probes;
mod profile;
const VERSION: &str = env!("CARGO_PKG_VERSION");
fn words(s: &str) -> Vec<String> {
    s.to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|x| !x.is_empty())
        .map(String::from)
        .collect()
}
fn count(ws: &[String], list: &str) -> usize {
    ws.iter()
        .filter(|w| list.split_whitespace().any(|s| s == *w))
        .count()
}
fn main() {
    let input: Value = serde_json::from_reader(std::io::stdin()).unwrap();
    let profiles = profile::profiles();
    if input["op"] == "profiles" {
        println!("{}", json!({"version":VERSION,"profiles":profiles}));
        return;
    }
    let docs = input["docs"].as_array().unwrap();
    let p = profile::profile(docs, &input["options"]);
    let mut out = json!({"version":VERSION,"profile":p});
    let mut chapters = Vec::new();
    let mut start = 0;
    while start < docs.len() {
        let first = &docs[start];
        let count = docs[start..]
            .iter()
            .take_while(|d| d["chapter"] == first["chapter"])
            .count();
        let end = start + count;
        let local = profile::profile(&docs[start..end], &input["options"]);
        let enough = local["segments"].as_u64().unwrap_or(0) >= 20;
        chapters.push(
            json!({"id":first["chapter"],"title":first["chapterTitle"],"local":local,
          "source":if enough {"chapter"} else {"book"},"profile":if enough {&local} else {&p}}),
        );
        start = end;
    }
    out["chapters"] = Value::Array(chapters);
    if input["op"] == "run" {
        probes::run(docs, &mut out);
    }
    println!("{out}");
}
