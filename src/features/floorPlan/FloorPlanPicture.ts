export interface FloorPlanPicture {
  imageUrl: string
  width: number
  height: number
  points: { tableId: number; tableNo: number; capacity: number; x: number; y: number }[]
}
