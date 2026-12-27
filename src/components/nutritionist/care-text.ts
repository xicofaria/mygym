/** The lines our own safety texts name, as the text writes them. */
const CONTACTS = [
  { phone: "808 24 24 24", name: "SNS 24" },
  { phone: "1411", name: "1411" },
  { phone: "112", name: "112" },
];

/** Two sentences at a time: each pair of our safety texts is one thought. */
export function careParagraphs(text: string): string[] {
  // No lookbehind: an iPhone before iOS 16.4 refuses the whole file for one.
  const sentences = text.match(/\S.*?[.!?](?= |$)/g) ?? [text];
  return sentences.flatMap((sentence, index) =>
    index % 2 === 0 ? sentences.slice(index, index + 2).join(" ") : [],
  );
}

/** Who can be called, in the order the text names them. */
export function careContacts(text: string): { label: string; href: string }[] {
  return CONTACTS.map((contact) => ({
    ...contact,
    at: text.search(new RegExp(`\\b${contact.phone}\\b`)),
  }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(({ phone, name }) => ({
      label: `Ligar ${name}`,
      href: `tel:${phone.replaceAll(" ", "")}`,
    }));
}
