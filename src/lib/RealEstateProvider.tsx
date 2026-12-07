import { useEffect, useReducer, type ReactNode } from 'react'
import { RealEstateContext, loadData, reducer, saveData } from './realEstateStore'

export function RealEstateProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, loadData)

  useEffect(() => {
    saveData(data)
  }, [data])

  return <RealEstateContext.Provider value={{ data, dispatch }}>{children}</RealEstateContext.Provider>
}
