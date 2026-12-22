import { createContext, useState } from 'react'

const RelationContext = createContext(null)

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

export { RelationContext, RelationProvider }