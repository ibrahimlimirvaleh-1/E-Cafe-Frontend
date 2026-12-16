export const holidayPresets = {
  newyear: { family: 'newyear', effect: 'snow', group: 'seasonal' },
  novruz: { family: 'novruz', effect: 'leaves', group: 'seasonal' },
  ramazan: { family: 'ramazan', effect: 'glow', group: 'seasonal' },
  qurban: { family: 'qurban', effect: 'gold', group: 'seasonal' },
  womens_day: { family: 'floral', effect: 'petals', group: 'special' },
  victory_may: { family: 'national', effect: 'gold', group: 'national' },
  independence: { family: 'national', effect: 'tricolor', group: 'national' },
  national_salvation: { family: 'national', effect: 'tricolor', group: 'national' },
  armed_forces: { family: 'national', effect: 'tricolor', group: 'national' },
  sovereignty: { family: 'national', effect: 'tricolor', group: 'national' },
  independence_restoration: { family: 'national', effect: 'tricolor', group: 'national' },
  victory_november: { family: 'national', effect: 'tricolor', group: 'national' },
  flag_day: { family: 'national', effect: 'tricolor', group: 'national' },
  constitution: { family: 'national', effect: 'tricolor', group: 'national' },
  national_revival: { family: 'national', effect: 'tricolor', group: 'national' },
  solidarity: { family: 'national', effect: 'tricolor', group: 'national' },
} as const

export const holidayKeys = Object.keys(holidayPresets) as (keyof typeof holidayPresets)[]
export const holidayGroups = ['seasonal', 'special', 'national'] as const
