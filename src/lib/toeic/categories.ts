export interface CategoryMeta {
  id: string;
  labelFr: string;
  shortLabelFr: string;
  part5Type?: "a" | "b" | "c" | "d" | "e";
  parts: number[];
  descriptionFr: string;
}

export const TOEIC_CATEGORIES: Record<string, CategoryMeta> = {
  // Les 5 types officiels et réels de la Part 5
  word_families: {
    id: "word_families",
    labelFr: "Familles de mots (morphologie)",
    shortLabelFr: "Familles de mots",
    part5Type: "a",
    parts: [5, 6],
    descriptionFr: "Même racine : nom, adjectif, adverbe, verbe (ex. inform / informative / information / informed).",
  },
  verb_forms: {
    id: "verb_forms",
    labelFr: "Formes verbales (temps, voix, modes)",
    shortLabelFr: "Formes verbales",
    part5Type: "b",
    parts: [5, 6],
    descriptionFr: "Temps, voix active/passive, -ing / to / base verbale, accord, subjonctif et conditionnels.",
  },
  pronouns: {
    id: "pronouns",
    labelFr: "Pronoms, relatifs & déterminants",
    shortLabelFr: "Pronoms",
    part5Type: "c",
    parts: [5, 6],
    descriptionFr: "Pronoms personnels, réfléchis, possessifs, relatifs et distributifs (they/them/their/themselves, neither/either).",
  },
  prep_vs_conj: {
    id: "prep_vs_conj",
    labelFr: "Prépositions vs Conjonctions",
    shortLabelFr: "Prép. vs Conj.",
    part5Type: "d",
    parts: [5, 6],
    descriptionFr: "Distinction syntaxique et logique préposition (+ nom) vs conjonction (+ proposition) : despite/although, due to/because.",
  },
  business_vocab: {
    id: "business_vocab",
    labelFr: "Vocabulaire & Collocations business",
    shortLabelFr: "Vocabulaire / Colloc.",
    part5Type: "e",
    parts: [5, 6, 7],
    descriptionFr: "4 mots de sens proche : un seul correct par collocation, registre ou nuance précise.",
  },

  // Alias historiques conservés pour compatibilité avant audit complet de la banque
  verb_tenses: {
    id: "verb_tenses",
    labelFr: "Formes verbales (temps & voix)",
    shortLabelFr: "Formes verbales",
    part5Type: "b",
    parts: [5, 6],
    descriptionFr: "Temps verbaux, concordance et voix passive.",
  },
  prepositions: {
    id: "prepositions",
    labelFr: "Prépositions vs Conjonctions",
    shortLabelFr: "Prépositions",
    part5Type: "d",
    parts: [5, 6],
    descriptionFr: "Prépositions et locutions prépositionnelles.",
  },
  connectors: {
    id: "connectors",
    labelFr: "Conjonctions & connecteurs",
    shortLabelFr: "Connecteurs",
    part5Type: "d",
    parts: [5, 6],
    descriptionFr: "Conjonctions de subordination et adverbes de liaison.",
  },
  conditionals_subjunctive: {
    id: "conditionals_subjunctive",
    labelFr: "Formes verbales (conditionnel / subjonctif)",
    shortLabelFr: "Conditionnel / Subj.",
    part5Type: "b",
    parts: [5, 6],
    descriptionFr: "Inversions sans if et subjonctif mandatif.",
  },
  pronouns_determiners: {
    id: "pronouns_determiners",
    labelFr: "Pronoms & déterminants",
    shortLabelFr: "Pronoms",
    part5Type: "c",
    parts: [5, 6],
    descriptionFr: "Pronoms réfléchis, possessifs et relatifs.",
  },
  participles_clauses: {
    id: "participles_clauses",
    labelFr: "Formes verbales (participes & infinitifs)",
    shortLabelFr: "Participes / Infinitifs",
    part5Type: "b",
    parts: [5, 6],
    descriptionFr: "Participes -ing/-ed, gérondif et infinitif.",
  },
  subject_verb_agreement: {
    id: "subject_verb_agreement",
    labelFr: "Formes verbales (accord sujet-verbe)",
    shortLabelFr: "Accord sujet-verbe",
    part5Type: "b",
    parts: [5, 6],
    descriptionFr: "Accord avec sujets complexes et éloignés.",
  },
  comparatives_quantifiers: {
    id: "comparatives_quantifiers",
    labelFr: "Comparatifs / quantifieurs",
    shortLabelFr: "Comparatifs / quant.",
    part5Type: "c",
    parts: [5, 6],
    descriptionFr: "Structures comparatives (than, the more... the more...) et quantifieurs (fewer/less, few/little).",
  },
  sentence_insertion: {
    id: "sentence_insertion",
    labelFr: "Insertion de phrase (Part 6)",
    shortLabelFr: "Insertion de phrase",
    parts: [6],
    descriptionFr: "Choisir la phrase qui assure la cohérence logique et référentielle entre les paragraphes.",
  },
  detail_retrieval: {
    id: "detail_retrieval",
    labelFr: "Repérage d'information précise",
    shortLabelFr: "Détail précis",
    parts: [3, 4, 7],
    descriptionFr: "Localiser rapidement un chiffre, une date, une condition ou une raison explicite.",
  },
  not_true: {
    id: "not_true",
    labelFr: "Questions négatives (NOT true)",
    shortLabelFr: "NOT true",
    parts: [7],
    descriptionFr: "Identifier l'unique affirmation absente ou contredite par le(s) document(s).",
  },
  cross_document: {
    id: "cross_document",
    labelFr: "Recoupement multi-documents",
    shortLabelFr: "Cross-document",
    parts: [7],
    descriptionFr: "Croiser deux ou trois documents (email + facture + planning) pour déduire la réponse.",
  },
  vocab_in_context: {
    id: "vocab_in_context",
    labelFr: "Synonyme en contexte (Part 7)",
    shortLabelFr: "Mot en contexte",
    parts: [7],
    descriptionFr: "Trouver le sens précis d'un mot polysémique dans le contexte exact du paragraphe.",
  },
  inference: {
    id: "inference",
    labelFr: "Inférence & implicite",
    shortLabelFr: "Inférence",
    parts: [3, 4, 7],
    descriptionFr: "Déduire ce qui est sous-entendu sans être formulé mot pour mot.",
  },
  paraphrase: {
    id: "paraphrase",
    labelFr: "Paraphrase & synonymie",
    shortLabelFr: "Paraphrase",
    parts: [3, 4, 7],
    descriptionFr: "Reconnaître une idée reformulée avec un lexique différent.",
  },
  indirect_response: {
    id: "indirect_response",
    labelFr: "Réponses indirectes (Part 2)",
    shortLabelFr: "Réponse indirecte",
    parts: [2],
    descriptionFr: "Réponses qui ne répondent pas par oui/non ou un fait direct (ex. renvoi vers un collègue, contre-question).",
  },
  graphic_matching: {
    id: "graphic_matching",
    labelFr: "Audio + Graphique / Tableau",
    shortLabelFr: "Audio + Visuel",
    parts: [3, 4],
    descriptionFr: "Croiser une information entendue dans l'audio avec un tableau, tarif, plan ou emploi du temps.",
  },
  speaker_intent: {
    id: "speaker_intent",
    labelFr: "Intention implicite du locuteur",
    shortLabelFr: "Intention implicite",
    parts: [3, 4],
    descriptionFr: "Comprendre ce que le locuteur sous-entend quand il dit une phrase précise en contexte.",
  },
  sound_trap: {
    id: "sound_trap",
    labelFr: "Pièges sonores & homophones",
    shortLabelFr: "Pièges sonores",
    parts: [1, 2, 3],
    descriptionFr: "Mots de sonorité proche ou répétition piégeuse d'un mot entendu dans l'audio.",
  },
  photo_action: {
    id: "photo_action",
    labelFr: "Photographie · Action en cours",
    shortLabelFr: "Action (Photo)",
    parts: [1],
    descriptionFr: "Identifier l'action exacte réalisée par une ou deux personnes sur la scène (present continuous).",
  },
  photo_state: {
    id: "photo_state",
    labelFr: "Photographie · État & position des objets",
    shortLabelFr: "État / Objets (Photo)",
    parts: [1],
    descriptionFr: "Distinguer un état résultatif (have been / are + participe passé) d'une action passive en cours (are being + participe passé).",
  },
};

export const PART5_CANONICAL_CATEGORIES = [
  TOEIC_CATEGORIES.word_families,
  TOEIC_CATEGORIES.verb_forms,
  TOEIC_CATEGORIES.pronouns,
  TOEIC_CATEGORIES.prep_vs_conj,
  TOEIC_CATEGORIES.business_vocab,
  TOEIC_CATEGORIES.comparatives_quantifiers,
];

export const TRAP_LABELS: Record<string, string> = {
  false_friend: "Faux ami FR/EN",
  prep_vs_conj: "Préposition vs Conjonction",
  inverted_conditional: "Conditionnel inversé (950)",
  mandative_subjunctive: "Subjonctif mandatif (950)",
  reduced_relative: "Relative / participiale réduite (950)",
  collocation_nuance: "Collocation / nuance lexicale",
  long_subject_agreement: "Accord avec sujet éloigné",
  part_of_speech_decoy: "Piège de nature grammaticale",
  tense_signal_mismatch: "Marqueur temporel piégeux",
  gerund_vs_infinitive: "Gérondif vs Infinitif",
  homophone: "Homophone / quasi-homophone",
  word_repetition: "Répétition d'un mot du contexte",
  indirect_response: "Réponse indirecte",
  not_true: "Question négative (NOT true)",
  cross_document: "Recoupement multi-documents",
};

export function getCategoryLabel(category: string): string {
  return TOEIC_CATEGORIES[category]?.labelFr ?? category;
}

export function getCategoryShortLabel(category: string): string {
  return TOEIC_CATEGORIES[category]?.shortLabelFr ?? category;
}

export function getTrapLabel(trapType: string | null | undefined): string | null {
  if (!trapType) return null;
  return TRAP_LABELS[trapType] ?? trapType;
}
