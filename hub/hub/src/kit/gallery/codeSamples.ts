// One sample of code per language of the kit CodeBlock: shown in the gallery's Code panel, read by the highlighter's tests.
import type { CodeLang } from '../data/Ids.pure';

export interface CodeSample {
  lang: Exclude<CodeLang, 'plain' | 'sh' | 'shell' | 'ansi'>;
  name: string;
  code: string;
}

export const CODE_SAMPLES: readonly CodeSample[] = [
  { lang: 'html', name: 'HTML', code: `<!doctype html>
<!-- The list fills itself -->
<ul id="pcs" class="grid" hidden></ul>
<style>
  .grid > li:hover { color: #0a5fbd; margin: 0 4px; }
</style>
<script type="module">
  const list = document.querySelector('#pcs');
  list.hidden = false; // show it
</script>` },
  { lang: 'html', name: 'SVG', code: `<?xml version="1.0"?>
<svg viewBox="0 0 8 8" xmlns="http://www.w3.org/2000/svg">
  <rect x="1" y="1" width="6" height="6" fill="#eeff22"/>
</svg>` },
  { lang: 'css', name: 'SCSS', code: `$gap: 8px;
@media (min-width: 40rem) {
  .card:hover, #main > li {
    width: calc(100% - #{$gap}); // both sides
    background: url("bg.png") no-repeat !important;
    color: var(--hx-ink, #101010);
  }
}` },
  { lang: 'js', name: 'JavaScript', code: `import { hoody } from 'hoody-sdk';

// Every computer that runs
const all = await hoody.computers.list({ limit: 50 });
const up = all.filter((c) => c.running && !/^test-/i.test(c.name));
console.log(\`\${up.length} running\`, up[0] ?? null);` },
  { lang: 'ts', name: 'TSX', code: `type Props = { names: string[]; onPick?: (name: string) => void };

export function Names({ names, onPick }: Props) {
  const [at, setAt] = useState<number | null>(null);
  return (
    <ul className="names">
      {names.map((n, i) => (
        <li key={n} aria-current={i === at} onClick={() => setAt(i)}>Don't press {n}</li>
      ))}
    </ul>
  );
}` },
  { lang: 'json', name: 'JSON', code: `{
  "name": "web-1",
  "ports": [80, 443],
  "public": true,
  "owner": null
}` },
  { lang: 'yaml', name: 'YAML', code: `name: web # the app
ports:
  - 8080
  - "9090"
enabled: true
image: ghcr.io/acme/web:1.4` },
  { lang: 'python', name: 'Python', code: `@app.get("/health")
def health(verbose: bool = False):  # liveness
    """Report the state."""
    return {"ok": True, "n": 3}` },
  { lang: 'bash', name: 'Shell', code: `hoody login
hoody computers list --realm $HOODY_REALM -o json
curl -fsSL $API/ping | jq .ok` },
  { lang: 'sql', name: 'SQL', code: `-- The last ten deploys
SELECT d.id, count(*) AS steps
FROM deploys d LEFT JOIN steps s ON s.deploy_id = d.id
WHERE d.branch = 'main' AND d.seconds > 40
GROUP BY d.id ORDER BY d.id DESC LIMIT 10;` },
  { lang: 'go', name: 'Go', code: `package main

import "fmt"

// Server answers on one port.
type Server struct{ port int }

func (s *Server) Run(names []string) error {
	fmt.Printf("on %d\\n", s.port)
	return nil
}` },
  { lang: 'rust', name: 'Rust', code: `#[derive(Debug)]
pub struct Job<'a> { name: &'a str, tries: u8 }

fn main() {
    let job = Job { name: "build", tries: 3 };
    println!("{:?} {}", job, 'x'); // print it
}` },
  { lang: 'c', name: 'C', code: `#include <stdio.h>
#define MAX 10

int main(void) {
  printf("%d\\n", MAX); /* ten */
  return 0;
}` },
  { lang: 'cpp', name: 'C++', code: `#include <vector>
template <typename T>
class Stack : public Base {
  std::vector<T> items;
  auto top() const -> T { return items.at(0); } // may throw
};` },
  { lang: 'csharp', name: 'C#', code: `using System;
public record Job(string Name)
{
    public int Tries { get; set; } = 3;
    string Path => @"c:\\jobs" + $"{Name}.json"; // where it lies
}` },
  { lang: 'java', name: 'Java', code: `@Override
public static void main(String[] args) {
  final var jobs = List.of("build", "test");
  System.out.println(jobs.size() + 1L); // three
}` },
  { lang: 'kotlin', name: 'Kotlin', code: `data class Job(val name: String, var tries: Int = 3)

fun main() {
  val jobs = listOf(Job("build"), Job("test"))
  println("\${jobs.size} jobs") // two
}` },
  { lang: 'swift', name: 'Swift', code: `struct JobView: View {
  @State private var tries = 3
  var body: some View {
    Text("Tries: \\(tries)") // live
  }
}` },
  { lang: 'php', name: 'PHP', code: `<h1 class="title"><?= $title ?></h1>
<?php
// The jobs, newest first
function jobs(array $rows): ?string {
  return count($rows) > 0 ? "found $rows[0]" : null;
}
?>` },
  { lang: 'ruby', name: 'Ruby', code: `class Job < Base
  attr_reader :name
  def done?(tries: 3) # a question
    @done = "yes" unless tries.nil?
  end
end` },
  { lang: 'lua', name: 'Lua', code: `local jobs = { build = 1, test = 2 } -- a table
function jobs.run(name)
  if not name then return nil end
  print("run " .. name)
end` },
  { lang: 'toml', name: 'TOML', code: `# The package
[package]
name = "relay"
version = "1.4.0"
retries = 3
private = true` },
  { lang: 'toml', name: '.env', code: `# Settings
export NODE_ENV=production
PORT=8080
BASE_URL="https://example.com"` },
  { lang: 'dockerfile', name: 'Dockerfile', code: `# Two steps
FROM node:22-alpine AS build
COPY --from=deps /app ./
RUN npm ci && echo "built in $PWD"
EXPOSE 8080
CMD ["node", "server.js"]` },
  { lang: 'makefile', name: 'Makefile', code: `CC := gcc
.PHONY: all
all: build test
	@$(CC) -o $@ main.c # compile
ifeq ($(DEBUG),1)
endif` },
  { lang: 'nix', name: 'Nix', code: `{ pkgs, ... }:
let port = 8080; in {
  # The web server
  services.nginx.enable = true;
  script = ''
    echo "on \${toString port}"
  '';
}` },
  { lang: 'markdown', name: 'Markdown', code: `# Relay

A **small** server, see [the docs](https://example.com).

- run \`relay start\`
> It needs Node 22.

\`\`\`js
const port = 8080; // the default
\`\`\`` },
  { lang: 'graphql', name: 'GraphQL', code: `# One job
query Job($id: ID!) @cached {
  job(id: $id, first: 10) { name ...Steps }
}
type Job implements Node { id: ID! tries: Int }` },
  { lang: 'powershell', name: 'PowerShell', code: `# Big files only
param($Path = "C:\\logs")
Get-ChildItem -Path $Path | Where-Object { $_.Length -gt 10 }
if ($env:CI) { Write-Host 'done' }` },
  { lang: 'http', name: 'HTTP', code: `POST /api/v1/jobs HTTP/1.1
Content-Type: application/json

{"name": "build", "tries": 3}` },
  { lang: 'diff', name: 'Diff', code: `--- a/src/server.ts
+++ b/src/server.ts
@@ -1,3 +1,4 @@
 import { serve } from './serve';
-const port = 3000; // fixed
+const port = Number(process.env.PORT ?? 8080);
+if (!port) throw new Error('no port');
 serve(port);` },
  { lang: 'generic', name: 'Elixir (not in the table)', code: `# Only what is certain
defmodule Relay do
  def port, do: 8080
  def name, do: "relay"
end` },
];
