import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createInfomaniakClient } from "liquid-potassium";

const skillsRoot = fileURLToPath(new URL("../skills/", import.meta.url));
const allowedOpenClawMetadataKeys = new Set(["requires", "primaryEnv"]);

test("bundled skills target the native Potassium plugin tools", async () => {
  const skillFiles = await listSkillFiles();

  assert.ok(skillFiles.length > 0, "expected bundled skills");

  for (const { skillName, skillPath } of skillFiles) {
    const markdown = await readFile(skillPath, "utf8");
    const frontmatter = extractFrontmatter(markdown, skillPath);
    const metadata = extractOpenClawMetadata(frontmatter, skillPath);

    assert.equal(findFrontmatterValue(frontmatter, "name"), skillName, `${skillName} frontmatter name must match directory`);
    assert.notEqual(skillName, "infomaniak", "bundle must not expose Infomaniak as a skill/tool name");
    assert.equal(findFrontmatterValue(frontmatter, "homepage"), "https://github.com/OpenCow42/potassium-openclaw");

    assert.deepEqual(metadata.requires?.config, ["plugins.entries.potassium.enabled"], `${skillName} must require the potassium plugin entry`);
    assert.ok(metadata.requires?.env?.includes("INFOMANIAK_TOKEN"), `${skillName} must require INFOMANIAK_TOKEN`);
    assert.equal(metadata.primaryEnv, "INFOMANIAK_TOKEN", `${skillName} must declare primaryEnv`);
    assert.equal(metadata.requires?.bins, undefined, `${skillName} must not require host binaries`);
    assert.equal(metadata.install, undefined, `${skillName} must not declare binary installer hints`);
    assert.deepEqual(
      Object.keys(metadata).sort(),
      [...allowedOpenClawMetadataKeys].sort(),
      `${skillName} must use only documented metadata.openclaw keys for the native plugin`,
    );

    assert.equal(markdown.includes("managed `exec`"), false, `${skillName} must not teach managed exec for Infomaniak API work`);
    assert.equal(markdown.includes("`pot`"), false, `${skillName} must not reference an external command`);
    assert.match(markdown, /infomaniak_(workflow|mail|search|describe|discover|call|domains)/, `${skillName} must reference registered Infomaniak tools`);
  }
});

test("documented read workflow examples run against the pinned SDK", async () => {
  const skillNames = ["kdrive-browsing", "mail-handling", "public-cloud"];
  const client = createInfomaniakClient({
    token: "fixture",
    fetch: async (input, init) => {
      const request = new Request(input, init);
      assert.equal(request.method, "GET");
      return Response.json({ result: "success", data: true });
    },
  });

  for (const skillName of skillNames) {
    const markdown = await readFile(join(skillsRoot, skillName, "SKILL.md"), "utf8");
    const examples = [...markdown.matchAll(/^```json\n([\s\S]*?)\n```$/gm)]
      .map(([, example]) => JSON.parse(example))
      .filter((example) => example?.domain && example.action);
    assert.ok(examples.length, `${skillName} must include a workflow example`);

    for (const example of examples) {
      const action = client.workflows.describeAction(example.domain, example.action);
      const inputNames = new Set(action.input.map(({ name }) => name));
      assert.equal(action.mutating, false, action.id);
      for (const field of Object.keys(example.input)) {
        assert.ok(inputNames.has(field), `${action.id} has no input named ${field}`);
      }
      await client.workflows.run(example);
    }
  }
});

async function listSkillFiles() {
  const entries = await readdir(skillsRoot, { withFileTypes: true });
  const skillFiles = [];

  for (const entry of entries.filter((candidate) => candidate.isDirectory())) {
    const skillPath = join(skillsRoot, entry.name, "SKILL.md");

    try {
      await readFile(skillPath, "utf8");
      skillFiles.push({ skillName: entry.name, skillPath });
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  return skillFiles;
}

function extractFrontmatter(markdown, skillPath) {
  const frontmatterMatch = markdown.match(/^---\n([\s\S]*?)\n---/);
  assert.ok(frontmatterMatch, `${skillPath} must have frontmatter`);
  return frontmatterMatch[1];
}

function findFrontmatterValue(frontmatter, key) {
  const prefix = `${key}: `;
  const line = frontmatter
    .split("\n")
    .find((candidate) => candidate.startsWith(prefix));

  return line?.slice(prefix.length).trim();
}

function extractOpenClawMetadata(frontmatter, skillPath) {
  const metadataLine = frontmatter
    .split("\n")
    .find((line) => line.startsWith("metadata: "));

  assert.ok(metadataLine, `${skillPath} must have metadata frontmatter`);

  const metadata = JSON.parse(metadataLine.slice("metadata: ".length));
  assert.ok(metadata.openclaw, `${skillPath} must have metadata.openclaw`);
  return metadata.openclaw;
}
