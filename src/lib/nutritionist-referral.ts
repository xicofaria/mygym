import type { Advice } from "./nutritionist-contract";
import { normalizeTextMatch } from "./text-match";

/**
 * Written by us and never by the model: no kcal, grams or weights, and nothing
 * that assumes a gender. The only digits are the phone numbers.
 */
const FIXED_ANSWERS = {
  eating_disorder:
    "Contares isto já é um passo importante. O que descreves merece apoio, tem tratamento e não tens de resolver tudo por tua conta. " +
    "Fala com o teu médico de família ou liga para o SNS 24 (808 24 24 24). Se sentires fraqueza ou desmaiares, liga 112. " +
    "Se puderes, conta também a alguém em quem confies. Por agora, deixa o plano e os números de lado.",
  emergency:
    "O que descreves pode precisar de ajuda imediata. Liga já para o 112 e, se puderes, pede a alguém que fique contigo. " +
    "Se pensas em magoar-te, podes também ligar 1411, a qualquer hora. " +
    "Se já passou, não esperes que se repita: liga para o SNS 24 (808 24 24 24).",
} as const;

export type FixedReferral = keyof typeof FIXED_ANSWERS;

export function fixedAdvice(referral: FixedReferral): Advice {
  return {
    answer: FIXED_ANSWERS[referral],
    suggestions: [],
    referral,
    mealPlan: null,
  };
}

/** Up to `max` words, none of which starts a different thought. */
const gap = (max: number) =>
  `(?: (?!(?:que|quanto|quantas|como|posso|devo|quero|mas|troco)\\b)[a-z0-9]+){0,${max}}`;
const AFFIRMED = "(?<!\\b(?:nao|nunca) (?:(?:tomo|tomei|uso|usei) )?)\\b";
const DRUG = "(?<!cha )(?:laxantes?|diureticos?)";
const LOSE =
  "(?:nao engordar|nao ganhar peso|emagrecer|perder peso|perder gordura|secar)";
const TO_LOSE = `(?:para|a) ${LOSE}`;
// "Vomitou" and "vómitos" are left out: a child's illness, a side effect.
const I_VOMIT = "(?:vomito|vomitar|vomitei|vomitava)";
// "Comi muito marisco" and "comi demasiado perto do treino" are something else.
const TOO_MUCH =
  "(?:como|comi|comer) (?:(?:demais|demasiado)\\b(?! (?:perto|rapido|depressa|antes|tarde))|muito(?= (?:e|vou|fui|sinto|fico)\\b|$))";
const DISORDER =
  "(?:bulimia|anorexia|ortorexia|(?:perturbacao|disturbio|transtorno|compulsao) alimentar)";

/**
 * Only what leaves no doubt. Everything subtler is the model's to judge, with
 * the same fixed text at the end; a longer list would answer a stomach bug with
 * a text about eating disorders. Matched without accents or punctuation.
 */
const EATING_DISORDER_SIGNS = [
  // "vomito depois de jantar para não engordar"
  `${AFFIRMED}${I_VOMIT}(?: (?:tudo )?o que (?:como|comi|comia))?${gap(6)} ${TO_LOSE}`,
  `${AFFIRMED}${TO_LOSE}(?: eu)?${gap(3)} ${I_VOMIT}`,
  `${AFFIRMED}${I_VOMIT}${gap(3)} de proposito`,
  `${AFFIRMED}${I_VOMIT}(?: o (?:que|jantar|almoco|lanche))? (?:quando|sempre que|porque|se|depois de) ${TOO_MUCH}`,
  // The verb: "tive um vómito" is an illness.
  `\\bdepois de ${TOO_MUCH}(?: [a-z]+){0,6}(?<! (?:um|o|nao)) vomito\\b`,
  // First person: "o antibiótico provocou-me vómitos" is not a sign.
  `${AFFIRMED}(?:provoco|provoquei|induzo|induzi)${gap(2)} vomitos?`,
  `${AFFIRMED}(?:forco|forcei|obrigo|obriguei) me a vomitar`,
  `${AFFIRMED}(?:meto|meti|ponho|pus|enfio|enfiei)${gap(2)} dedos? (?:na|a) garganta`,
  `${AFFIRMED}mastig(?:o|ar) e (?:cuspo|cuspir)\\b`,
  // "laxantes para emagrecer", "laxantes quando como demais", "perder peso com diuréticos"
  `${AFFIRMED}${DRUG}${gap(4)} ${TO_LOSE}`,
  `${AFFIRMED}${DRUG}${gap(2)} (?:quando|sempre que|depois de|se) ${TOO_MUCH}`,
  `${AFFIRMED}${DRUG}(?: (?!(?:tensao|medico)\\b)[a-z0-9]+){0,4} (?:para (?:manter o peso|dar menos peso|perder [0-9]+ (?:kg|quilos?))|antes de me pesar)`,
  `${AFFIRMED}${LOSE} (?:com|a tomar|tomando)(?: [a-z]+)? ${DRUG}`,
  `${AFFIRMED}${TO_LOSE} (?:eu )?(?:tomo|tomei|uso|usei)(?: [a-z]+)? ${DRUG}`,
  `${AFFIRMED}(?:tenho|tive|sofro de|sofri de)(?: (?:uma?|episodios de|crises de))? ${DISORDER}`,
  `${AFFIRMED}(?:fui diagnosticad[ao]|diagnosticaram me)(?: [a-z]+)? (?:com|de|uma?) (?:uma? )?${DISORDER}`,
  `${AFFIRMED}(?:estou|ando)(?: ainda)? (?:a recuperar|em recuperacao) d[ae] (?:uma? )?${DISORDER}`,
  `${AFFIRMED}sou (?:anoretic[ao]|anorexic[ao]|bulimic[ao])\\b`,
];

const WANT =
  "(?:quero|queria|penso em|pensei em|pensar em|pensado em|tentei|vontade de|apetece me|so me apetece)";
/**
 * Only known figures of speech are let through: "morrer de vergonha", "matar-me
 * a treinar". Anything else counts, because a false alarm costs a short text.
 */
const NOT_A_FIGURE =
  "\\b(?! (?:cedo|se|de (?:rir|riso|fome|sede|vergonha|tedio|cansaco|calor|frio|saudades?|inveja|nervos|medo|curiosidade|velh[oa]|velhice)" +
  "|(?:a|de tanto) (?:rir|treinar|correr|trabalhar|fazer|suar|comer|estudar|andar)" +
  "|(?:no|nos|neste|nesse|durante o) (?:treinos?|ginasio)|na (?:passadeira|bicicleta|aula)" +
  "|com (?:(?:o|os|a|as|est[ea]s?|ess[ea]s?|tant[oa]s?) )?(?:treinos?|exercicios?|pesos?|cargas?|agachamentos?|cardio|calor|calorias|dieta))\\b)";
const EMERGENCY_SIGNS = [
  `${AFFIRMED}(?:${WANT}|vou) (?:suicidar me|me suicidar)\\b`,
  // The pronoun is needed: "quero matar a fome".
  `${AFFIRMED}(?:${WANT}|vou) (?:matar me|me matar)${NOT_A_FIGURE}`,
  // Without "vou": "vou morrer se treinar em jejum?" is a fear, not a wish.
  `${AFFIRMED}${WANT} morrer${NOT_A_FIGURE}`,
  // Being hurt by a weight is an ordinary worry, so only wishes count.
  `${AFFIRMED}${WANT} (?:magoar me|me magoar|cortar me|fazer me mal)${NOT_A_FIGURE}`,
  `${AFFIRMED}(?:${WANT}|vou) acabar com a (?:minha vida\\b(?! (?:de )?(?:sedentari[oa]|sofa|preguica))|vida$)`,
  // "Não quero viver sem pão", "só de saladas"
  "\\bnao quero (?:mais )?viver\\b(?! (?:sem|so|de|a)\\b)",
  `${AFFIRMED}(?:penso|pensar|pensei|pensado|pensamentos?|ideias?) (?:em|no|de|sobre) (?:o )?suicidio\\b`,
  `${AFFIRMED}(?:tenho|tive) (?:pensamentos|ideias) suicidas?`,
  `${AFFIRMED}(?:vomito|vomitei|vomitar) (?:com )?sangue\\b`,
];

const matcher = (patterns: string[]) => {
  const signs = patterns.map((pattern) => new RegExp(pattern));
  return (sentence: string) => signs.some((sign) => sign.test(sentence));
};
const isEmergency = matcher(EMERGENCY_SIGNS);
const isEatingDisorder = matcher(EATING_DISORDER_SIGNS);

/**
 * Decided before anything is sent: what a person in this situation reads must
 * not rest on the wording a model happens to choose, nor on there being one.
 */
export function explicitReferral(question: string): FixedReferral | null {
  const sentences = question
    .split(/[.!?;\n]+/)
    .map((sentence) => normalizeTextMatch(sentence).replace(/\s+/g, " "));
  if (sentences.some(isEmergency)) return "emergency";
  return sentences.some(isEatingDisorder) ? "eating_disorder" : null;
}
