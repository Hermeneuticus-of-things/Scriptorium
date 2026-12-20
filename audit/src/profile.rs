use super::{count, json, words, Value};
pub fn profiles() -> Value {
    json!({"general":36,"fiction":42,"expository":32})
}
pub fn profile(docs: &[Value], opts: &Value) -> Value {
    let mut ro = 0;
    let mut en = 0;
    let mut dialog = 0;
    let mut sizes = Vec::new();
    let mut explain = 0;
    let mut first = 0;
    let mut total = 0;
    let mut lines = 0;
    for d in docs {
        let s = d["text"].as_str().unwrap();
        let w = words(s);
        total += w.len();
        ro += count(
            &w,
            "și în că este o un la din cu se care pentru sunt iar de",
        );
        en += count(&w, "and in that is the a an of with which for are this was");
        first += count(&w, "eu noi meu mea i my we our");
        explain+=count(&w,"deoarece prin urmare conform rezultă înseamnă exemplu because therefore according example means evidence");
        sizes.extend(
            s.split(['.', '!', '?', '\n'])
                .map(|s| words(s).len())
                .filter(|n| *n > 0),
        );
        for l in s.lines().map(str::trim).filter(|l| !l.is_empty()) {
            lines += 1;
            if l.starts_with(['—', '–', '„', '"', '“']) {
                dialog += 1;
            }
        }
    }
    let inferred = if dialog >= 2 && dialog * 4 >= lines && explain < dialog {
        "fiction"
    } else if explain >= 3 && explain > dialog * 2 {
        "expository"
    } else {
        "general"
    };
    let genre = opts["genre"].as_str().unwrap_or(inferred);
    let lang = if ro >= 3 && ro > en * 2 {
        "ro"
    } else if en >= 3 && en > ro * 2 {
        "en"
    } else {
        "und"
    };
    let baseline = profiles()[genre].as_u64().unwrap_or(36);
    sizes.sort_unstable();
    let median = sizes.get(sizes.len() / 2).copied().unwrap_or_default() as u64;
    let calibrated = if sizes.len() >= 20 {
        (baseline + 2 * median)
            .div_ceil(2)
            .clamp(baseline - 8, baseline + 8)
    } else {
        baseline
    };
    let limit = opts["sentenceWords"].as_u64().unwrap_or(calibrated);
    json!({"genre":genre,"language":opts["language"].as_str().unwrap_or(lang),"sentenceWords":limit,
 "inferred":{"genre":inferred,"language":lang},"overrides":opts,
 "baseline":baseline,"medianWords":median,"segments":sizes.len(),"calibratedWords":calibrated,
 "confidence":if total<100||inferred=="general"||lang=="und"{"low"}else{"medium"},
 "evidence":{"words":total,"documents":docs.len(),"blocks":lines,"dialogue":dialog,"explanation":explain,"firstPersonMarkers":first,"ro":ro,"en":en},
 "reason":format!("{dialog}/{lines} blocuri cu marcaj de dialog, {explain} indicii explicative, {first} de persoana I, RO {ro}, EN {en}")})
}
