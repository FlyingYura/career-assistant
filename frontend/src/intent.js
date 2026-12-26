// Shared by chat and Universal Search. Specific actions take precedence over
// broad terms like "job" and "skills". Leave open-ended questions to chat.
export function workflowIntent(raw, hasRole) {
  const q = raw
    .trim()
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[?.!]+$/, "")
    .replace(/^(?:please |can you |could you |would you )+/, "");
  if (!q || q.includes("\n") || q.length > 500 || /https?:\/\//.test(q)) return;
  const current =
    /\b(?:this|the current|current|selected|active|that|the selected|my current|this specific) (?:job|role|vacancy|position|opening|posting)\b/.test(
      q,
    );
  const across =
    /\b(?:all|across|multiple|other|saved|my) (?:my |the |saved )?(?:jobs|roles|positions|vacancies)\b/.test(
      q,
    );
  if (
    /^(prepare|create|build|generate|make).*(application|everything.*apply)|^application package/.test(
      q,
    )
  )
    return "package";
  if (/^(prepare|prep|help me prepare).*interview/.test(q)) return "prep";
  if (
    /^(?:create|build|make|generate).*(study plan|learning plan|roadmap)|^two.week plan/.test(
      q,
    )
  )
    return "plan";
  if (
    /^(?:tailor|adapt|customize|rewrite|make).*\b(resume|cv)\b|^(?:tailor|adapt|customize|rewrite|make).*résumé/.test(
      q,
    )
  )
    return "tailor";
  if (/^(weekly review|review my week|summari[sz]e my week)/.test(q))
    return "weekly";
  if (
    /^(portfolio audit|audit my portfolio|which .*project.*improve)/.test(q) &&
    !current
  )
    return "audit";
  if (
    /^(?:review mistakes|what .*wrong)|\b(interview answers?|interview mistakes?|weak answers?)\b/.test(
      q,
    ) &&
    /wrong|weak|mistakes?|improve/.test(q)
  )
    return "weak";
  if (across && /gaps?|missing|improve|lack/.test(q)) return "gaps";
  if (
    /^(which|rank|compare|prioritize).*(vacancies|roles|jobs|positions|prioriti)|^which (job|vacancy|role|position) (should|is|fits|matches)/.test(
      q,
    )
  )
    return "rank";

  const fit =
    /\b(improve|improvement|missing|lack|gaps?|qualified|qualify|fit|suitable|strengths?|weaknesses|match|compatibility|requirements?|work on|focus on|brush up|learn|study|meet|ready|stand out)\b/.test(
      q,
    );
  if (
    current &&
    fit &&
    !/\b(cover letter|write|draft|explain how to use)\b/.test(q)
  )
    return "fit";
  if (
    !current &&
    !across &&
    /^(?:(?:help me )?(?:find|search|show|look for|recommend|suggest|i(?:'m| am) looking for)\b.*\b(?:jobs?|positions?|vacanc(?:y|ies)|roles?|openings?)\b|job hunt$)/.test(
      q,
    )
  )
    return "hunt";
  if (
    /^(?:check|calculate|assess|evaluate|rate|review) (?:my |the )?(?:fit|compatibility|match|qualifications)\b|^(?:am i|do i) (?:a good fit|qualified|qualify|meet the requirements)|^what(?:'s| is) my match score$/.test(
      q,
    )
  )
    return "fit";
  if (
    hasRole &&
    /^(?:what (?:can|should|do) i (?:need to )?(?:improve|work on|focus on|learn)|what (?:skills? )?am i missing|how (?:well )?do i match|what are my weaknesses)( next)?$/.test(
      q,
    )
  )
    return "fit";
  if (/^(career gaps|skill gaps|what skills am i missing)/.test(q))
    return "gaps";
  if (/^what are my weaknesses/.test(q)) return "weak";
}
