export const rentStatuses = {
  not_verified: { label: "Not verified" },
  overdue: { label: "Overdue" },
  due: { label: "Due" },
  upcoming: { label: "Upcoming" },
  paid: { label: "Paid" },
  none: { label: "No rent due yet" },
  inactive: { label: "Inactive" },
} as const;

export type RentStatusKey = keyof typeof rentStatuses;

export const rentStatusOrder = Object.keys(rentStatuses) as RentStatusKey[];

export function parseRentStatus(value: string | null): RentStatusKey {
  return value !== null && value in rentStatuses ? (value as RentStatusKey) : "none";
}
