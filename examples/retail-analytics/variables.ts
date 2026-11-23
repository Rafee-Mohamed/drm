/** Application-owned identifiers; DRM treats these as ordinary typed values. */
export const propertyIds = {
  region: 30,
  checkoutChannel: 31,
} as const;

export const customerPropertyNames = {
  loyaltyTier: 'tier',
} as const;
