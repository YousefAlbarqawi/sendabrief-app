// Shared field parsing for Create SOP / Update SOP - both take "one item per
// line" text fields (matching the Steps convention) and turn them into the
// arrays Sendabrief's API expects.

const toSteps = (rawSteps) =>
  (rawSteps || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text) => ({ text }));

const toRoles = (rawRoles) =>
  (rawRoles || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

// Each line is "Term: Definition" - only the first colon splits, so a
// definition can itself contain colons.
const toDefinitions = (rawDefinitions) =>
  (rawDefinitions || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const splitAt = line.indexOf(":");
      if (splitAt === -1) return { term: line, definition: "" };
      return {
        term: line.slice(0, splitAt).trim(),
        definition: line.slice(splitAt + 1).trim(),
      };
    });

module.exports = { toSteps, toRoles, toDefinitions };
