export type Lang = "en" | "ta";
export const SCRIPTS: Record<Lang, { title: string; text: string }[]> = {
  en: [
    { title: "Morning walk", text: "Every morning I walk along the quiet street, listening to birds and the distant hum of the city waking up. The air is cool, and the sky slowly turns from grey to gold." },
    { title: "The library", text: "The old library smelled of paper and rain. I picked a book at random, sat by the window, and read until the evening lights flickered on outside." },
  ],
  ta: [
    { title: "காலை நடை", text: "ஒவ்வொரு காலையும் நான் அமைதியான தெருவில் நடந்து செல்கிறேன். பறவைகளின் இனிய ஒலியும், மெல்ல விழிக்கும் நகரத்தின் சத்தமும் என் மனதை மகிழ்விக்கின்றன." },
    { title: "மழைக்காலம்", text: "மழைக்காலத்தில் மண்ணின் வாசனை எனக்கு மிகவும் பிடிக்கும். ஜன்னல் ஓரம் அமர்ந்து சூடான தேநீர் குடித்துக்கொண்டே மழையை ரசிப்பது ஒரு தனி சுகம்." },
  ],
};


/**
 * Conservative Tamil colloquialisation for common formal phrases.
 * This is an optional starting point; users can edit the result before generation.
 */
export function makeTamilConversational(text: string): string {
  const replacements: Array<[string, string]> = [
    ["எப்படி இருக்கிறீர்கள்", "எப்படி இருக்கீங்க"],
    ["எப்படி இருக்கிறாய்", "எப்படி இருக்க"],
    ["செய்துகொண்டு இருக்கிறேன்", "பண்ணிட்டு இருக்கேன்"],
    ["செய்து கொண்டிருக்கிறேன்", "பண்ணிக்கிட்டு இருக்கேன்"],
    ["செய்கிறீர்கள்", "பண்ணுறீங்க"],
    ["செய்கிறேன்", "பண்ணுறேன்"],
    ["செய்கிறாய்", "பண்ணுற"],
    ["இருக்கிறீர்கள்", "இருக்கீங்க"],
    ["இருக்கிறேன்", "இருக்கேன்"],
    ["இருக்கிறது", "இருக்கு"],
    ["வேண்டும்", "வேணும்"],
    ["மிகவும்", "ரொம்ப"],
    ["எதற்காக", "எதுக்கு"],
    ["அதனால்", "அதனால"],
    ["இப்போது", "இப்போ"],
    ["என்னுடைய", "என்னோட"],
    ["உன்னுடைய", "உன்னோட"],
    ["உங்களுடைய", "உங்களோட"],
  ];
  return replacements.reduce((result, [formal, spoken]) => result.replaceAll(formal, spoken), text);
}
