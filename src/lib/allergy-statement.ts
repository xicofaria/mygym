import { namesForbiddenFood } from "./forbidden-words";
import { FOOD_RESTRICTIONS } from "./meal-plan-types";
import { normalizeTextMatch } from "./text-match";

const NOT_DENIED = "(?<!\\b(?:nao|nunca|se|sem) )\\b";
/** Up to three words, none of which turns the sentence into something else. */
const FEW =
  "(?:um pouco de )?(?:(?!(?:nao|nem|sem|se|que|de|menos|zero|nenhum|nenhuma|medo|duvidas?|curiosidade|perguntas?)\\b)[a-z0-9]+ ){0,3}";
const CONDITION =
  "(?:alergias?|intolerancias?|doenca celiaca|reac?cao alergica|reac?coes alergicas|choque anafilatico|anafilaxia)\\b";
const PERSON = "(?:alergic[oa]|intolerantes?|celiac[oa])\\b";

const STATEMENTS = [
  `${NOT_DENIED}sou ${FEW}${PERSON}`,
  `${NOT_DENIED}(?:tenho|tive|ganhei|desenvolvi|descobri|apanhei|sofro de|sofri de|faco|fiz|estou com|fiquei com|ando com|(?:da|deu|causa|causou|faz|fez|provoca|provocou) me) ${FEW}${CONDITION}`,
  `\\b(?:diagnosticaram me|diagnosticad[oa] com|detetaram me) ${FEW}(?:${CONDITION}|${PERSON})`,
  `\\bdiagnosticad[oa] como ${FEW}${PERSON}`,
  // "Alérgica a ovo, troca o almoço", "a minha alergia ao leite"
  `^${PERSON}(?= (?:a|as|ao|aos) )`,
  `\\bminha (?:alergia|intolerancia) (?:a|as|ao|aos)\\b`,
  `${NOT_DENIED}com (?:alergia|intolerancia) (?:a|as|ao|aos)\\b`,
].map((pattern) => new RegExp(pattern));

/** Only with a food that carries one of the 14: "comer tarde faz-me mal" is not this. */
const REACTION =
  /(?<!\b(?:nao|nunca) )\b(?:(?:faz|fazem|fez|fizeram|cai|caem|caiu) me (?:muito |tao |sempre )?mal|(?:da|dao|deu) me (?:comichao|urticaria|a volta a barriga))\b|\bnao (?:tolero|posso (?:comer|beber|consumir|ingerir))\b/;
const ANY_ALLERGEN = { restrictions: [...FOOD_RESTRICTIONS], avoid: [] };
/** "Hoje não posso comer peixe" is about a day. */
const FOR_NOW = /\b(?:hoje|agora|amanha|esta semana|a noite|tarde|antes|depois|porque)\b/;

/**
 * Whether the person writes that a food can make them ill. A sentence must never
 * be the only record of that, so nothing is changed in the plan until it is marked.
 * Asking what an allergy is, or denying one, does not count.
 */
export function statesAllergy(text: string): boolean {
  return text
    .split(/[.!?;\n]+/)
    .map((sentence) => normalizeTextMatch(sentence).replace(/\s+/g, " "))
    .some(
      (sentence) =>
        STATEMENTS.some((pattern) => pattern.test(sentence)) ||
        (REACTION.test(sentence) &&
          !FOR_NOW.test(sentence) &&
          (/\b(?:gluten|lactose)\b/.test(sentence) ||
            namesForbiddenFood(sentence, ANY_ALLERGEN))),
    );
}
