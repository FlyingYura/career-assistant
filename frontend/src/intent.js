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
  if (/^(?:don't|do not|never|stop|cancel)\b/.test(q)) return;
  const sourcing =
    /^(?:help me )?(?:find|search|look for|recommend|show|hunt for)\b/.test(q);
  const preparation =
    /\b(?:tailor|customize|adapt|prepare|prep|draft|generate|rewrite)\b/.test(
      q,
    ) &&
    /(?:résumé|\b(?:resume|cv|application|interviews?|questions)\b)/.test(q);
  if (
    /^find (?:&|and) prepare$/.test(q) ||
    (sourcing &&
      preparation &&
      !/\b(?:don't|without|do not|saved)\b/.test(q) &&
      /\b(?:jobs?|vacanc(?:y|ies)|roles?|positions?|openings?|developer|engineer|matches)\b/.test(
        q,
      ))
  )
    return "pipeline";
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
  if (
    /\b(?:explain|teach me|how (?:does|do|can) (?:i|you|this))\b/.test(q) &&
    /\b(?:search|find|filter|save|add|upload|use)\b/.test(q)
  )
    return;
  if (across && /gaps?|missing|improve|lack/.test(q)) return "gaps";
  if (
    /^(which|rank|compare|prioritize).*(vacancies|roles|jobs|positions|prioriti)|^which (job|vacancy|role|position) (should|is|fits|matches)/.test(
      q,
    )
  )
    return "rank";

  if (
    /^(?:how (?:well )?(?:do i (?:fit|match)|does (?:my )?(?:resume|cv|profile) match)|what (?:skills? (?:do i lack|am i missing)|are my gaps)|am i (?:ready|qualified|a good fit)) (?:for )?(?:it|this|that)$/.test(
      q,
    )
  )
    return "fit";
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
  const searchRequest =
    /^(?:help me )?(?:find|search|show|look for|recommend|suggest|any|are there|i need|i want|i'm looking for|i am looking for|looking for)\b/.test(
      q,
    ) &&
    /\b(?:developer|engineer|jobs?|positions?|vacanc(?:y|ies)|roles?|openings?)\b/.test(
      q,
    );
  const shortSearch =
    /^(?:[\w.#+/-]+ +){0,4}(?:jobs|openings|vacancies)(?: in [\w-]+)?$/.test(q);
  const otherRequest =
    /\b(?:saved|rank|compare|which|what|why|how|applied|become|interview|my applications|job description|job market|job search tips|delete|remove|track|explain|save|review)\b/.test(
      q,
    );
  if (
    !current &&
    !across &&
    !otherRequest &&
    (searchRequest || shortSearch || q === "job hunt")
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

// Only continue an immediately preceding, completed search. Never borrow
// filters from another thread or a cancelled/unfinished workflow.
export function refineHunt(raw, previous) {
  if (
    !previous?.criteria ||
    previous.kind !== "hunt" ||
    previous.cancelled ||
    previous.step !== previous.steps.length
  )
    return false;
  const q = raw
    .toLowerCase()
    .trim()
    .replace(/[?!.]+$/, "");
  return (
    /^(?:(?:what about|how about|only|just|make (?:it|that)|try|and|show me|switch to) )?(?:in |near |only )?(?:remote(?: work)?|any city|any level|any location|on[- ]?site|hybrid|senior|junior|middle|lead|mid|intern|trainee|python|java|\.net|c#|c\+\+|react|devops|ai\/ml|ml\/ai|node\.js|qa|rust|php|golang|data science|data engineer|front end|kyiv|lviv|odesa|kharkiv|warsaw|prague|dnipro|krakow)(?: (?:jobs|ones|roles|positions))?(?: only| instead)?$/u.test(
      q,
    ) ||
    /^(?:(?:what about|how about|and|only|just) )?in [\p{L}-]+(?: only| instead)?$/u.test(
      q,
    )
  );
}
