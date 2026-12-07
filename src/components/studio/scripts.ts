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
