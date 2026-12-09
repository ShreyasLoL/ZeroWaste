export type OrganizationRole = 'donor' | 'ngo';

export interface SchematicCoordinate {
  /** Normalized horizontal position on schematic canvas (0..100) */
  x: number;
  /** Normalized vertical position on schematic canvas (0..100) */
  y: number;
}

export interface Organization {
  id: string;
  name: string;
  role: OrganizationRole;
  institutionType: string;
  neighborhood: string;
  addressLabel: string;
  contactName: string;
  contactPhone: string;
  /** Optional WGS84 coordinates (Bengaluru / user pin) */
  lat?: number;
  lng?: number;
  /** Schematic coordinate for non-geographic topology preview */
  schematicPoint: SchematicCoordinate;
  /** NGO-specific operational attributes */
  dailyCapacityServings?: number;
  acceptedCategories?: DonationCategory[];
  dietaryCapabilities?: DietaryTag[];
  avoidedAllergens?: Allergen[];
  operatingWindowLabel?: string;
  operatingStartHour?: number;
  operatingEndHour?: number;
  hasColdChainTransport?: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: OrganizationRole;
  organizationId: string;
  isDemo?: boolean;
}

export interface RegisterOrganizationInput {
  role: OrganizationRole;
  name: string;
  institutionType: string;
  addressLabel: string;
  neighborhood: string;
  lat: number;
  lng: number;
  contactName: string;
  contactPhone: string;
  displayName: string;
  dailyCapacityServings?: number;
  acceptedCategories?: DonationCategory[];
  dietaryCapabilities?: DietaryTag[];
  operatingStartHour?: number;
  operatingEndHour?: number;
  hasColdChainTransport?: boolean;
}

export type DonationCategory =
  | 'cooked_meals'
  | 'bakery_pastry'
  | 'fresh_produce'
  | 'packaged_dry'
  | 'dairy_chilled';

export type StorageCondition =
  | 'hot_held_above_60c'
  | 'refrigerated_below_5c'
  | 'ambient_dry'
  | 'frozen_below_minus18c';

export type QuantityUnit = 'kg' | 'trays' | 'portions' | 'boxes';

export type Allergen =
  | 'gluten'
  | 'dairy'
  | 'nuts'
  | 'soy'
  | 'eggs'
  | 'sesame'
  | 'shellfish';

export type DietaryTag =
  | 'vegetarian'
  | 'vegan'
  | 'halal_friendly'
  | 'jain_friendly'
  | 'gluten_free';

export type DonationStatus =
  | 'created'
  | 'screening'
  | 'available'
  | 'matched'
  | 'allocated'
  | 'pickup_scheduled'
  | 'collected'
  | 'distributed'
  | 'completed'
  | 'requires_review'
  | 'cancelled'
  | 'expired'
  | 'ineligible'
  | 'pickup_unsuccessful';

export type ScreeningOutcome =
  | 'eligible_for_consideration'
  | 'requires_review'
  | 'ineligible';

export interface ScreeningRuleResult {
  ruleId: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface ScreeningAssessment {
  id: string;
  evaluatedAt: string;
  outcome: ScreeningOutcome;
  summary: string;
  rules: ScreeningRuleResult[];
  /** Explicit statement distinguishing software heuristics from food-safety verification */
  disclaimer: string;
  reviewedByHuman?: boolean;
  humanReviewNotes?: string;
}

export interface Donation {
  id: string;
  donorId: string;
  title: string;
  category: DonationCategory;
  quantityValue: number;
  quantityUnit: QuantityUnit;
  totalServings: number;
  remainingServings: number;
  preparedAt: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  expiresAt: string;
  storageCondition: StorageCondition;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
  locationLabel: string;
  handlingNotes: string;
  status: DonationStatus;
  screening: ScreeningAssessment;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDonationInput {
  donorId: string;
  title: string;
  category: DonationCategory;
  quantityValue: number;
  quantityUnit: QuantityUnit;
  totalServings: number;
  preparedAt: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  expiresAt: string;
  storageCondition: StorageCondition;
  allergens: Allergen[];
  dietaryTags: DietaryTag[];
  locationLabel: string;
  handlingNotes: string;
}

export type RecommendationFactorKey =
  | 'distance'
  | 'servings_fit'
  | 'time_urgency'
  | 'demand_alignment'
  | 'collection_capacity'
  | 'dietary_compatibility'
  | 'pickup_availability';

export interface RecommendationFactor {
  key: RecommendationFactorKey;
  label: string;
  score: number; // 0..100
  weight: number; // 0..1
  strength: 'strong' | 'moderate' | 'constraint';
  explanation: string;
}

export interface DonationRecommendation {
  donationId: string;
  ngoId: string;
  compatibilityIndex: number; // 0..100 deterministic weighted sum
  schematicDistanceKm: number;
  estimatedTransitMinutes: number;
  recommendedServings: number;
  methodology: 'deterministic_weighted_heuristic_demo';
  factors: RecommendationFactor[];
  summaryReason: string;
  avoidedAllergenMatches?: Allergen[];
}

export type AllocationStatus =
  | 'reserved'
  | 'pickup_scheduled'
  | 'collected'
  | 'distributed'
  | 'completed'
  | 'cancelled'
  | 'pickup_unsuccessful';

export interface Allocation {
  id: string;
  donationId: string;
  ngoId: string;
  allocatedServings: number;
  status: AllocationStatus;
  reservedAt: string;
  notes?: string;
}

export interface CreateAllocationInput {
  donationId: string;
  ngoId: string;
  requestedServings: number;
  notes?: string;
}

export type VehicleType = 'insulated_van' | 'cargo_bike' | 'refrigerated_truck' | 'sedan_totes';

export type PickupStatus = 'scheduled' | 'collected' | 'unsuccessful' | 'cancelled';

export interface CollectionVerificationChecklist {
  temperatureChecked: boolean;
  packagingIntact: boolean;
  allergensConfirmed: boolean;
  verifierName: string;
}

export interface Pickup {
  id: string;
  allocationId: string;
  donationId: string;
  ngoId: string;
  scheduledFor: string;
  vehicleType: VehicleType;
  courierName: string;
  insulatedContainersCount: number;
  status: PickupStatus;
  verification?: CollectionVerificationChecklist;
  collectedAt?: string;
  unsuccessfulReason?: string;
  distributionNotes?: string;
  distributedServings?: number;
  distributedAt?: string;
  completedAt?: string;
}

export interface SchedulePickupInput {
  allocationId: string;
  scheduledFor: string;
  vehicleType: VehicleType;
  courierName: string;
  insulatedContainersCount: number;
}

export interface StatusEvent {
  id: string;
  donationId: string;
  allocationId?: string;
  fromStatus?: DonationStatus | AllocationStatus;
  toStatus: DonationStatus | AllocationStatus;
  actorRole: 'donor' | 'ngo' | 'screening_rule' | 'system';
  actorLabel: string;
  note: string;
  timestamp: string;
}

export interface NotificationItem {
  id: string;
  recipientRole: OrganizationRole | 'all';
  recipientOrgId?: string;
  title: string;
  detail: string;
  donationId?: string;
  severity: 'info' | 'review' | 'success' | 'warning';
  createdAt: string;
  read: boolean;
}

export interface ImpactSnapshot {
  totalDonationsCount: number;
  activeDonationsCount: number;
  totalServingsOffered: number;
  totalServingsAllocated: number;
  totalServingsDistributed: number;
  activeAllocationRoutes: number;
  expiringSoonCount: number;
  isSimulatedDemo: true;
}
