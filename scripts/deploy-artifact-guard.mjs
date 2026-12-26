export const validateArtifactCandidate = ({
  event,
  conclusion,
  headSha,
  branch,
  buildSha,
  buildKind,
  manifest,
  latestMainSha,
  requiredJobs = ["frontend", "analysis", "kofi", "actionlint"],
}) => {
  const reasons = [];
  if (branch !== "main") reasons.push(`branch ${branch} is not main`);
  if (event !== "push" && event !== "workflow_dispatch") reasons.push(`event ${event} is not a trusted CI trigger`);
  if (conclusion !== "success") reasons.push(`CI conclusion ${conclusion} is not success`);
  if (!headSha || headSha !== buildSha) reasons.push("build SHA does not match the CI head SHA");
  if (latestMainSha && headSha !== latestMainSha) reasons.push(`head ${headSha} is superseded by ${latestMainSha}`);
  if (buildKind !== "live") reasons.push(`build kind ${buildKind} is not live`);
  for (const job of requiredJobs) {
    if (manifest?.jobs?.[job] !== "success") reasons.push(`required job ${job} is not successful`);
  }
  if (!manifest?.distFiles || manifest.distFiles <= 0) reasons.push("dist manifest is empty");
  if (!manifest?.distDigest) reasons.push("dist digest is missing");
  return { ok: reasons.length === 0, reasons };
};
