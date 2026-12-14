import { createContext } from 'react'

export const ProductPhotoContext = createContext<Readonly<Record<number, string>>>({})
