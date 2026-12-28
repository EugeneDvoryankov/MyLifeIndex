// Secure Flourish, Human Flourishing Program at Harvard University (CC BY-NC 4.0).
// https://hfh.fas.harvard.edu/measuring-flourishing — see neon/README.md.
// Position is part of the stored data format. Never reorder existing items.
const health = ["Poor", "Excellent"] as const
const agreement = ["Strongly disagree", "Strongly agree"] as const
const truth = ["Not true of me", "Completely true of me"] as const
const worry = ["Always worry", "Never worry"] as const

export const domains = [
  {
    label: "Happiness and Life Satisfaction",
    questions: [
      ["Overall, how satisfied are you with life as a whole these days?", "Not at all satisfied", "Completely satisfied"],
      ["In general, how happy or unhappy do you usually feel?", "Extremely unhappy", "Extremely happy"],
    ],
  },
  {
    label: "Mental and Physical Health",
    questions: [
      ["In general, how would you rate your physical health?", ...health],
      ["How would you rate your overall mental health?", ...health],
    ],
  },
  {
    label: "Meaning and Purpose",
    questions: [
      ["Overall, to what extent do you feel the things you do in your life are worthwhile?", "Not at all worthwhile", "Completely worthwhile"],
      ["I understand my purpose in life.", ...agreement],
    ],
  },
  {
    label: "Character and Virtue",
    questions: [
      ["I always act to promote good in all circumstances, even in difficult and challenging situations.", ...truth],
      ["I am always able to give up some happiness now for greater happiness later.", ...truth],
    ],
  },
  {
    label: "Close Social Relationships",
    questions: [
      ["I am content with my friendships and relationships.", ...agreement],
      ["My relationships are as satisfying as I would want them to be.", ...agreement],
    ],
  },
  {
    label: "Financial and Material Stability",
    questions: [
      ["How often do you worry about being able to meet normal monthly living expenses?", ...worry],
      ["How often do you worry about safety, food, or housing?", ...worry],
    ],
  },
] as const

export type Assessment = { month: string; answers: number[]; revision: number }

export function scoreAssessment(answers: readonly (number | null)[]) {
  // A missing answer is distinct from a deliberate zero. Check sparse arrays too.
  if (answers.length !== 12 || !Array.from(answers).every(
    n => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 10,
  )) return null

  // Both worry scales already run from most frequent to least frequent.
  const values = answers as readonly number[]
  const scores = domains.map((_, i) => (values[i * 2] + values[i * 2 + 1]) / 2)
  const total = values.reduce((sum, n) => sum + n, 0)
  return { scores, total, average: total / 12 }
}

export function monthLabel(month: string) {
  return new Date(month + "T00:00:00Z").toLocaleDateString("en", {
    month: "long", year: "numeric", timeZone: "UTC",
  })
}
