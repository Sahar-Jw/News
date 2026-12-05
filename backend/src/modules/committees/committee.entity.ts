/** sector = the committees list; women = the businesswomen committee page. Each kind is its own main category (COMMITTEE / WOMEN_COMMITTEE). */
export const COMMITTEE_KINDS = ['sector', 'women'] as const;
export type CommitteeKind = (typeof COMMITTEE_KINDS)[number];
/** Two groups of the committees page (tabs): specialized committees and sectoral committees. Stored in the committee's own data (extra.group), so no migration is needed; an unset value counts as sectoral. */
export const COMMITTEE_GROUPS = ['specialized', 'sectoral'] as const;
export type CommitteeGroup = (typeof COMMITTEE_GROUPS)[number];
export const MEMBER_ROLES = ['chair', 'secretary', 'vice', 'member'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
/** each activity kind is its own main category: COMMITTEE_MEETING, COMMITTEE_VISIT, COMMITTEE_RECOMMENDATION, COMMITTEE_OUTPUT, COMMITTEE_EVENT, COMMITTEE_INITIATIVE */
export const ACTIVITY_KINDS = ['meeting', 'visit', 'recommendation', 'output', 'event', 'initiative', 'success'] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];
/** what an "event" is, so the activities page can filter them: a get-together, a workshop or a participation in an exhibition */
export const EVENT_TYPES = ['gathering', 'workshop', 'expo'] as const;
