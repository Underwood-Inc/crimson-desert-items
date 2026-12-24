export interface LabeledVendorPrice {
  label: string
  copper: number
}

export interface SoldByVendorRow {
  seller: string
  shop: string
  prices: LabeledVendorPrice[]
  requirement?: string
}
