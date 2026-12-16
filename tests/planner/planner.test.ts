import { describe, expect, it } from "vitest";
import { planImprovements, type AffectedFile, type ImprovementProposal } from "../../src/core/planner/planner.js";
import { renderImprovementPlanMarkdown } from "../../src/core/planner/reports.js";
import type { Finding } from "../../src/core/analyzer/analyzer.js";

const finding = (overrides: Partial<Finding> = {}): Finding => ({
  id: "validation.workflow", category: "validation", severity: "medium", confidence: "high",
  title: "Validation workflow identified", description: "A workflow was observed.", impact: "Execution has not been confirmed.",
  recommendation: "Review the declared validation workflow.", source: ["scanner.ci"],
  evidence: [{ source: "path", path: ".github/workflows/ci.yml", observed: "Workflow path found.", interpretation: "Path and commands only." }],
  ...overrides,
});
const files = (proposal: ImprovementProposal): AffectedFile[] => proposal.affectedFiles.files;

describe("Improvement Planner refinement", () => {
  it("creates a concrete, evidence-based test investigation without asserting tests pass", () => {
    const plan = planImprovements([
      finding({ id: "testing.tests-found", category: "testing", severity: "info", title: "Test files found", description: "Two test paths were identified.", impact: "Their execution has not been verified.", recommendation: "Use the test command identified to validate execution.", evidence: [{ source: "path", path: "tests/api.test.ts", observed: "tests/api.test.ts", interpretation: "Path recognized as a test." }] }),
      finding({ id: "testing.command-found", category: "testing", severity: "info", title: "Test command found", recommendation: "Run it.", evidence: [{ source: "config", path: "package.json", observed: "test: vitest run", interpretation: "Script declared in manifest." }] }),
    ]);
    const proposal = plan.proposals.find(p => p.relatedFindingIds.includes("testing.tests-found"))!;
    expect(proposal.actionType).toBe("investigation");
    expect(proposal.actionPlan.join(" ")).toContain("vitest run");
    expect(proposal.actionPlan.join(" ")).toContain("não trate a descoberta");
    expect(proposal.validationCriteria.join(" ")).toContain("código de saída");
    expect(proposal.relatedFindingIds).toContain("testing.tests-found");
    expect(proposal.relatedFindingIds).toContain("testing.command-found");
    expect(proposal.evidence).toEqual(expect.arrayContaining([expect.objectContaining({ path: "package.json", observed: "test: vitest run" })]));
  });

  it("investigates CI provider instead of inventing a GitHub Actions configuration", () => {
    const proposal = planImprovements([finding({ id: "validation.ci-unverified", severity: "low", confidence: "low", title: "CI not identified", description: "No recognized workflow was returned.", recommendation: "Confirm whether another CI system is used.", evidence: [{ source: "scanner.ci", observed: "Workflow list empty.", interpretation: "Other providers may not be covered." }] })]).proposals[0];
    expect(proposal.actionType).toBe("investigation");
    expect(proposal.execution_readiness).toBe("needs_review");
    expect(proposal.implementationApproach).toContain("não criar workflow de GitHub Actions por suposição");
    expect(proposal.actionPlan.join(" ")).toContain("provedor");
    expect(proposal.affectedFiles.files).toEqual(expect.arrayContaining([expect.objectContaining({ path: null, status: "not_checked" })]));
  });

  it("suggests a safe metadata-only environment-file check and never claims secret exposure", () => {
    const proposal = planImprovements([finding({ id: "security.environment-files", category: "security", severity: "info", title: "Environment files", description: "A .env path was found.", impact: "Version-control status is not known.", recommendation: "Check whether the local file is versioned.", evidence: [{ source: "path", path: "config/.env", observed: ".env present; content not read", interpretation: "Presence and path only." }] })]).proposals[0];
    expect(proposal.actionType).toBe("investigation");
    expect(proposal.execution_readiness).toBe("ready");
    expect(proposal.actionPlan.join(" ")).toMatch(/não abra|não leia/i);
    expect(proposal.rationale).toContain("sem pressupor que existam segredos expostos");
    expect(files(proposal)).toContainEqual(expect.objectContaining({ path: "config/.env", status: "found" }));
  });

  it("distinguishes found, checked-missing, unchecked and proposed file paths", () => {
    const plan = planImprovements([
      finding({ id: "instructions.not-identified", category: "instructions", severity: "info", confidence: "low", title: "Instructions not identified", description: "No recognized instruction document was found.", recommendation: "Confirm whether local instructions are needed.", evidence: [{ source: "scanner.agentDocs", observed: "AGENTS.md: not found", interpretation: "Only this checked path is missing." }] }),
      finding({ id: "documentation.readme-not-identified", category: "documentation", severity: "low", confidence: "low", title: "README not identified", recommendation: "Check alternate documentation locations.", evidence: [{ source: "scanner.agentDocs", path: "README.md", observed: "No README evidence supplied.", interpretation: "Absence outside checked paths is not confirmed." }] }),
    ]);
    const instructions = plan.proposals.find(p => p.relatedFindingIds.includes("instructions.not-identified"))!;
    expect(files(instructions)).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: "AGENTS.md", status: "not_found" }),
      expect.objectContaining({ path: "AGENTS.md", status: "proposed" }),
    ]));
    const docs = plan.proposals.find(p => p.relatedFindingIds.includes("documentation.readme-not-identified"))!;
    expect(files(docs)).toContainEqual(expect.objectContaining({ path: "README.md", status: "not_checked" }));
    expect(docs.affectedFiles.existing).not.toContain("README.md");
  });

  it("marks file paths inferred from positive Scanner evidence as found and preserves source evidence", () => {
    const proposal = planImprovements([finding({ id: "testing.tests-found", category: "testing", severity: "info", recommendation: "Validate discovered tests.", evidence: [{ source: "path", observed: "tests/unit/a.test.ts", interpretation: "Path recognized as a test." }] })]).proposals[0];
    expect(files(proposal)).toContainEqual(expect.objectContaining({ path: "tests/unit/a.test.ts", status: "found", evidence: [expect.objectContaining({ source: "path" })] }));
  });

  it("marks the proposed instruction document needs_review and explains why", () => {
    const proposal = planImprovements([finding({ id: "instructions.not-identified", category: "instructions", severity: "info", confidence: "low", title: "Instructions not identified", recommendation: "Confirm whether instructions are needed.", evidence: [{ source: "scanner.agentDocs", observed: "AGENTS.md: not found", interpretation: "Checked path only." }] })]).proposals[0];
    expect(proposal.actionType).toBe("modification");
    expect(proposal.execution_readiness).toBe("needs_review");
    expect(proposal.execution_readiness_rationale).toMatch(/hierarquia|confirmação/i);
    expect(proposal.affectedFiles.proposed).toEqual(["AGENTS.md"]);
  });

  it("blocks test execution preparation when the test command is missing and links the dependency", () => {
    const plan = planImprovements([
      finding({ id: "testing.tests-found", category: "testing", severity: "high", recommendation: "Validate test execution.", evidence: [{ source: "path", path: "test/a.spec.ts", observed: "test/a.spec.ts", interpretation: "Recognized test path." }] }),
      finding({ id: "testing.command-unverified", category: "testing", severity: "low", confidence: "low", title: "Test command unavailable", recommendation: "Check for another test runner.", evidence: [{ source: "scanner.npmScripts", observed: "No test script was identified.", interpretation: "Other mechanisms were not checked." }] }),
    ]);
    const validation = plan.proposals.find(p => p.relatedFindingIds.includes("testing.tests-found"))!;
    const prerequisite = plan.proposals.find(p => p.relatedFindingIds.includes("testing.command-unverified"))!;
    expect(validation.dependsOn).toContain(prerequisite.id);
    expect(validation.execution_readiness).toBe("blocked");
    expect(validation.execution_readiness_rationale).toContain(prerequisite.id);
    expect(validation.priority).toBe("medium");
  });

  it("uses distinct benefit, risk, rationale, limitations and validation text", () => {
    const proposal = planImprovements([finding({ id: "instructions.not-identified", category: "instructions", severity: "info", confidence: "low", description: "Project-specific guidance was not identified.", impact: "Coding agents may miss project conventions.", recommendation: "Review instruction paths.", evidence: [{ source: "scanner.agentDocs", observed: "AGENTS.md: not found", interpretation: "Checked path only." }] })]).proposals[0];
    expect(proposal.expectedBenefits[0]).toContain("convenções");
    expect(proposal.expectedBenefits[0]).not.toContain("Esclarecer ou reduzir o impacto");
    expect(proposal.rationale).not.toBe(proposal.risks[0]);
    expect(proposal.rationale).not.toBe(proposal.limitations.join(" "));
    expect(proposal.validationCriteria.join(" ")).toMatch(/duplicações|conflitos/i);
  });

  it("keeps qualitative priorities conservative for weak evidence and low-severity findings", () => {
    const weakHigh = finding({ severity: "high", confidence: "low" });
    const strongMedium = finding({ severity: "medium", confidence: "high" });
    const riskyMedium = finding({ severity: "medium", confidence: "high", impact: "Potential credential exposure in production." });
    const info = finding({ id: "security.environment-files", category: "security", severity: "info", confidence: "high" });
    expect(planImprovements([weakHigh]).proposals[0].priority).toBe("low");
    expect(planImprovements([strongMedium]).proposals[0].priority).toBe("medium");
    expect(planImprovements([strongMedium]).proposals[0].actionType).toBe("improvement");
    expect(planImprovements([riskyMedium]).proposals[0].priority).toBe("high");
    expect(planImprovements([info]).proposals[0].priority).toBe("low");
  });

  it("records findings without justified action and handles empty input", () => {
    expect(planImprovements([]).proposals).toEqual([]);
    const result = planImprovements([finding({ severity: "info" })]);
    expect(result.proposals).toEqual([]);
    expect(result.noAction[0].findingId).toBe("validation.workflow");
  });

  it("preserves grouped finding IDs, complete evidence and JSON serialization", () => {
    const plan = planImprovements([finding({ id: "validation.one" }), finding({ id: "validation.two", evidence: [] })]);
    expect(plan.proposals).toHaveLength(1);
    expect(plan.proposals[0].relatedFindingIds).toEqual(["validation.one", "validation.two"]);
    const decoded = JSON.parse(JSON.stringify(plan));
    expect(decoded.proposals[0].execution_readiness).toBe("needs_review");
    expect(decoded.proposals[0].evidence).toEqual(plan.proposals[0].evidence);
  });

  it("renders all requested distributions, file states and readiness rationale concisely", () => {
    const proposal = planImprovements([finding({ id: "instructions.not-identified", category: "instructions", severity: "info", confidence: "low", title: "Instructions not identified", recommendation: "Review instruction hierarchy.", evidence: [{ source: "scanner.agentDocs", observed: "AGENTS.md: not found", interpretation: "Checked path only." }] })]);
    const md = renderImprovementPlanMarkdown(proposal);
    expect(md).toContain("Distribuição por tipo de ação");
    expect(md).toContain("Prontidão para execução");
    expect(md).toContain("not_found");
    expect(md).toContain("proposto");
    expect(md).toContain("execution_readiness");
    expect(md.length).toBeLessThan(5000);
  });

  it("accepts optional absent fields conservatively and rejects invalid records", () => {
    const sparse = { id: "security.environment-files", category: "security", severity: "low", title: "Sparse" };
    const result = planImprovements([sparse]);
    expect(result.proposals[0].confidence).toBe("low");
    expect(result.proposals[0].execution_readiness).toBe("blocked");
    expect(() => planImprovements({ findings: [] })).toThrow(/array/);
    expect(() => planImprovements([finding({ severity: "urgent" as Finding["severity"] })])).toThrow(/severidade/);
    expect(() => planImprovements([finding(), finding()])).toThrow(/duplicado/);
    expect(() => planImprovements([finding({ evidence: [null as unknown as Finding["evidence"][number]] })])).toThrow(/Evidence inválida/);
  });

  it("does not mutate Analyzer findings", () => {
    const input = [finding()];
    const before = JSON.stringify(input);
    planImprovements(input);
    expect(JSON.stringify(input)).toBe(before);
  });
});
