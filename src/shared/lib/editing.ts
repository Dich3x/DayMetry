import { createContext, useContext } from 'react'

export const EditingContext = createContext(false)

export function useEditing() {
  return useContext(EditingContext)
}
