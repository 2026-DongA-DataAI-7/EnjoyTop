import { useState } from 'react'
import { RelationContext } from './relations'

const RelationProvider = ({ children }) => {
  const [relationsByEmployee, setRelationsByEmployee] = useState({})

  const changeRelation = (employeeId, relation) => {
    setRelationsByEmployee((prev) => ({
      ...prev,
      [employeeId]: relation,
    }))
  }

  return (
    <RelationContext.Provider value={{ relationsByEmployee, changeRelation, setRelationsByEmployee }}>
      {children}
    </RelationContext.Provider>
  )
}

export { RelationProvider }