use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::Duration;

const VERSION: &str = "0.1.0";

#[derive(Clone, Debug)]
enum Json {
    Null,
    Bool(bool),
    Num(f64),
    Str(String),
    Arr(Vec<Json>),
    Obj(Vec<(String, Json)>),
}

impl Json {
    fn get(&self, key: &str) -> Option<&Json> {
        match self {
            Json::Obj(items) => items.iter().find(|(k, _)| k == key).map(|(_, v)| v),
            _ => None,
        }
    }

    fn text(&self) -> String {
        match self {
            Json::Str(s) => s.clone(),
            Json::Num(n) => n.to_string(),
            Json::Bool(b) => b.to_string(),
            _ => String::new(),
        }
    }

    fn number(&self) -> f64 {
        match self {
            Json::Num(n) => *n,
            Json::Str(s) => s.parse().unwrap_or(0.0),
            _ => 0.0,
        }
    }
}

struct Parser {
    src: Vec<char>,
    pos: usize,
}

impl Parser {
    fn new(input: &str) -> Self {
        Self { src: input.chars().collect(), pos: 0 }
    }

    fn ws(&mut self) {
        while self.pos < self.src.len() && self.src[self.pos].is_whitespace() {
            self.pos += 1;
        }
    }

    fn parse(&mut self) -> Result<Json, String> {
        self.ws();
        let value = self.value()?;
        self.ws();
        Ok(value)
    }

    fn value(&mut self) -> Result<Json, String> {
        self.ws();
        match self.src.get(self.pos).copied() {
            Some('"') => Ok(Json::Str(self.string()?)),
            Some('{') => self.object(),
            Some('[') => self.array(),
            Some('t') => { if self.literal("true") { Ok(Json::Bool(true)) } else { Err("Geçersiz true".to_string()) } }
            Some('f') => { if self.literal("false") { Ok(Json::Bool(false)) } else { Err("Geçersiz false".to_string()) } }
            Some('n') => { if self.literal("null") { Ok(Json::Null) } else { Err("Geçersiz null".to_string()) } }
            Some(c) if c == '-' || c.is_ascii_digit() => self.number(),
            Some(c) => Err(format!("Beklenmeyen JSON karakteri: {}", c)),
            None => Err("JSON boş".to_string()),
        }
    }

    fn literal(&mut self, word: &str) -> bool {
        let chars: Vec<char> = word.chars().collect();
        if self.pos + chars.len() > self.src.len() {
            return false;
        }
        if self.src[self.pos..self.pos + chars.len()] == chars[..] {
            self.pos += chars.len();
            true
        } else {
            false
        }
    }

    fn string(&mut self) -> Result<String, String> {
        if self.src.get(self.pos) != Some(&'"') {
            return Err("String bekleniyor".to_string());
        }
        self.pos += 1;
        let mut out = String::new();
        while self.pos < self.src.len() {
            let ch = self.src[self.pos];
            self.pos += 1;
            match ch {
                '"' => return Ok(out),
                '\\' => {
                    let esc = self.src.get(self.pos).copied().ok_or("Kaçış dizisi eksik")?;
                    self.pos += 1;
                    match esc {
                        '"' => out.push('"'),
                        '\\' => out.push('\\'),
                        '/' => out.push('/'),
                        'b' => out.push('\u{0008}'),
                        'f' => out.push('\u{000c}'),
                        'n' => out.push('\n'),
                        'r' => out.push('\r'),
                        't' => out.push('\t'),
                        'u' => {
                            let mut hex = String::new();
                            for _ in 0..4 {
                                hex.push(self.src.get(self.pos).copied().ok_or("Unicode kaçışı eksik")?);
                                self.pos += 1;
                            }
                            let code = u32::from_str_radix(&hex, 16).map_err(|_| "Geçersiz Unicode kaçışı")?;
                            out.push(char::from_u32(code).unwrap_or('\u{fffd}'));
                        }
                        other => return Err(format!("Geçersiz kaçış dizisi: {}", other)),
                    }
                }
                other => out.push(other),
            }
        }
        Err("String kapanmadı".to_string())
    }

    fn number(&mut self) -> Result<Json, String> {
        let start = self.pos;
        while self.pos < self.src.len() {
            let ch = self.src[self.pos];
            if ch.is_ascii_digit() || matches!(ch, '-' | '+' | '.' | 'e' | 'E') {
                self.pos += 1;
            } else {
                break;
            }
        }
        let raw: String = self.src[start..self.pos].iter().collect();
        raw.parse::<f64>().map(Json::Num).map_err(|_| "Geçersiz sayı".to_string())
    }

    fn array(&mut self) -> Result<Json, String> {
        self.pos += 1;
        let mut items = Vec::new();
        loop {
            self.ws();
            if self.src.get(self.pos) == Some(&']') {
                self.pos += 1;
                return Ok(Json::Arr(items));
            }
            items.push(self.value()?);
            self.ws();
            match self.src.get(self.pos) {
                Some(',') => self.pos += 1,
                Some(']') => {
                    self.pos += 1;
                    return Ok(Json::Arr(items));
                }
                _ => return Err("Dizi kapanmadı".to_string()),
            }
        }
    }

    fn object(&mut self) -> Result<Json, String> {
        self.pos += 1;
        let mut items = Vec::new();
        loop {
            self.ws();
            if self.src.get(self.pos) == Some(&'}') {
                self.pos += 1;
                return Ok(Json::Obj(items));
            }
            let key = self.string()?;
            self.ws();
            if self.src.get(self.pos) != Some(&':') {
                return Err("Nokta iki nokta bekleniyor".to_string());
            }
            self.pos += 1;
            let value = self.value()?;
            items.push((key, value));
            self.ws();
            match self.src.get(self.pos) {
                Some(',') => self.pos += 1,
                Some('}') => {
                    self.pos += 1;
                    return Ok(Json::Obj(items));
                }
                _ => return Err("Nesne kapanmadı".to_string()),
            }
        }
    }
}

fn escape(value: &str) -> String {
    let mut out = String::new();
    for ch in value.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c < ' ' => out.push_str(&format!("\\u{:04x}", c as u32)),
            c => out.push(c),
        }
    }
    out
}

fn estimate_tokens(text: &str) -> usize {
    let value = text.trim();
    if value.is_empty() {
        return 0;
    }
    let chars = value.chars().count() as f64;
    let words = value.split_whitespace().count() as f64;
    ((chars / 4.0 + words * 0.15).ceil() as usize).max(1)
}

fn clip(text: &str, max_tokens: usize) -> String {
    let total = estimate_tokens(text).max(1);
    let ratio = (max_tokens as f64 / total as f64).min(1.0);
    let char_budget = ((text.chars().count() as f64 * ratio).floor() as usize).max(1);
    let mut out: String = text.chars().take(char_budget).collect();
    while estimate_tokens(&out) > max_tokens && !out.is_empty() {
        out.pop();
    }
    while out.ends_with(|c: char| c.is_whitespace()) {
        out.pop();
    }
    out
}

fn compact_text(text: &str, max_tokens: usize) -> String {
    let budget = max_tokens.max(32);
    if estimate_tokens(text) <= budget {
        return text.to_string();
    }
    let mut out: Vec<String> = Vec::new();
    let mut used = 0usize;
    for para in text.split("\n\n") {
        let clean = para.trim();
        if clean.is_empty() {
            continue;
        }
        let cost = estimate_tokens(clean);
        if used + cost <= budget {
            out.push(clean.to_string());
            used += cost;
        } else {
            let left = budget.saturating_sub(used);
            if left > 16 {
                out.push(clip(clean, left));
            }
            break;
        }
    }
    if out.is_empty() {
        clip(text, budget)
    } else {
        out.join("\n\n")
    }
}

fn words(text: &str) -> Vec<String> {
    text.to_lowercase()
        .chars()
        .flat_map(|c| if c.is_alphanumeric() { Some(c) } else { Some(' ') })
        .collect::<String>()
        .split_whitespace()
        .filter(|w| w.chars().count() > 2)
        .map(|w| w.chars().take(12).collect())
        .collect()
}

fn search_score(title: &str, body: &str, terms: &[String]) -> f64 {
    let title_words = words(title);
    let body_words = words(body);
    terms.iter().map(|term| {
        let title_hits = title_words.iter().filter(|w| w.starts_with(term.as_str())).count() as f64;
        let body_hits = body_words.iter().filter(|w| w.starts_with(term.as_str())).count() as f64;
        title_hits * 3.0 + body_hits.min(20.0)
    }).sum()
}

fn send_json(stream: &mut TcpStream, status: u16, body: &str) {
    let reason = match status {
        200 => "OK",
        400 => "Bad Request",
        404 => "Not Found",
        _ => "Internal Server Error",
    };
    let response = format!(
        "HTTP/1.1 {} {}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{}",
        status,
        reason,
        body.as_bytes().len(),
        body
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

fn read_request(stream: &mut TcpStream) -> Option<(String, String, String)> {
    let mut data = Vec::new();
    let mut chunk = [0u8; 8192];
    let header_end = loop {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => return None,
            Ok(n) => {
                data.extend_from_slice(&chunk[..n]);
                if let Some(pos) = data.windows(4).position(|w| w == b"\r\n\r\n") {
                    break pos;
                }
                if data.len() > 2_000_000 {
                    return None;
                }
            }
        }
    };
    let head = String::from_utf8_lossy(&data[..header_end]).to_string();
    let mut lines = head.lines();
    let request_line = lines.next()?.to_string();
    let mut parts = request_line.split_whitespace();
    let method = parts.next()?.to_string();
    let path = parts.next()?.to_string();
    let content_length = head.lines()
        .find(|line| line.to_ascii_lowercase().starts_with("content-length:"))
        .and_then(|line| line.split_once(':'))
        .and_then(|(_, value)| value.trim().parse::<usize>().ok())
        .unwrap_or(0)
        .min(4_000_000);
    let body_start = header_end + 4;
    while data.len() < body_start + content_length {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => return None,
            Ok(n) => data.extend_from_slice(&chunk[..n]),
        }
    }
    let body = String::from_utf8_lossy(&data[body_start..body_start + content_length]).to_string();
    Some((method, path, body))
}

fn handle(stream: &mut TcpStream) {
    let Some((method, path, body)) = read_request(stream) else {
        return;
    };
    let route = path.split('?').next().unwrap_or("");
    match (method.as_str(), route) {
        ("GET", "/api/perf/health") => {
            let payload = format!(
                "{{\"ok\":true,\"engine\":\"class-rust-perf\",\"version\":\"{}\",\"endpoints\":[\"/api/perf/tokenize\",\"/api/perf/compact\",\"/api/perf/search\"]}}",
                VERSION
            );
            send_json(stream, 200, &payload);
        }
        ("POST", "/api/perf/tokenize") => {
            let parsed = Parser::new(&body).parse().unwrap_or(Json::Obj(Vec::new()));
            let text = parsed.get("text").map(|v| v.text()).unwrap_or_default();
            let tokens = estimate_tokens(&text);
            send_json(stream, 200, &format!("{{\"ok\":true,\"engine\":\"rust\",\"tokens\":{}}}", tokens));
        }
        ("POST", "/api/perf/compact") => {
            let parsed = Parser::new(&body).parse().unwrap_or(Json::Obj(Vec::new()));
            let text = parsed.get("text").map(|v| v.text()).unwrap_or_default();
            let max_tokens = parsed.get("maxTokens").or_else(|| parsed.get("max_tokens")).map(|v| v.number() as usize).unwrap_or(2048).max(32);
            let compacted = compact_text(&text, max_tokens);
            let tokens = estimate_tokens(&compacted);
            send_json(stream, 200, &format!("{{\"ok\":true,\"engine\":\"rust\",\"text\":\"{}\",\"tokens\":{}}}", escape(&compacted), tokens));
        }
        ("POST", "/api/perf/search") => {
            let parsed = Parser::new(&body).parse().unwrap_or(Json::Obj(Vec::new()));
            let query = parsed.get("query").map(|v| v.text()).unwrap_or_default();
            let limit = parsed.get("limit").map(|v| v.number() as usize).unwrap_or(6).clamp(1, 20);
            let items = match parsed.get("items") {
                Some(Json::Arr(values)) => values.clone(),
                _ => Vec::new(),
            };
            let terms = words(&query);
            let mut scored: Vec<(String, String, String, f64)> = items.iter().filter_map(|item| {
                let id = item.get("id").map(|v| v.text()).unwrap_or_default();
                let title = item.get("title").map(|v| v.text()).unwrap_or_default();
                let text = item.get("text").map(|v| v.text()).unwrap_or_default();
                let score = search_score(&title, &text, &terms);
                if score > 0.0 { Some((id, title, text, score)) } else { None }
            }).collect();
            scored.sort_by(|a, b| b.3.partial_cmp(&a.3).unwrap_or(std::cmp::Ordering::Equal));
            let rows: Vec<String> = scored.into_iter().take(limit).map(|(id, title, text, score)| {
                format!("{{\"id\":\"{}\",\"title\":\"{}\",\"text\":\"{}\",\"score\":{:.4}}}", escape(&id), escape(&title), escape(&text), score)
            }).collect();
            send_json(stream, 200, &format!("{{\"ok\":true,\"engine\":\"rust\",\"results\":[{}]}}", rows.join(",")));
        }
        _ => send_json(stream, 404, "{\"ok\":false,\"error\":\"Bilinmeyen Rust perf yolu\"}"),
    }
}

fn main() {
    let host = std::env::var("CLASS_PERF_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
    let port = std::env::var("CLASS_PERF_PORT").ok().and_then(|v| v.parse::<u16>().ok()).unwrap_or(18080);
    let listener = match TcpListener::bind((host.as_str(), port)) {
        Ok(listener) => listener,
        Err(err) => {
            eprintln!("Class Rust perf başlatılamadı: {}", err);
            std::process::exit(1);
        }
    };
    println!("Class Rust perf hazır: http://{}:{}/api/perf/health", host, port);
    for incoming in listener.incoming() {
        match incoming {
            Ok(mut stream) => {
                let _ = stream.set_read_timeout(Some(Duration::from_secs(8)));
                let _ = stream.set_write_timeout(Some(Duration::from_secs(8)));
                handle(&mut stream);
            }
            Err(err) => eprintln!("Bağlantı hatası: {}", err),
        }
    }
}
