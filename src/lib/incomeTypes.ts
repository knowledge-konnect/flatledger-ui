/** Money from flats that is not maintenance, and money from outside. */
export const incomeTypeOptions = [
  { value: 'lift_usage_charges', label: 'Lift usage charges' },
  { value: 'parking_income', label: 'Parking income' },
  { value: 'bank_interest', label: 'Bank interest' },
  { value: 'other_income', label: 'Other income' },
];

export const incomeTypeLabels: Record<string, string> = Object.fromEntries(incomeTypeOptions.map(({ value, label }) => [value, label]));
