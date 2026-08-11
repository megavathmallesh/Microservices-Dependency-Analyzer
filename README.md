# Microservices Dependency Analyzer

**Live Demo:** [https://microservices-dependency-analyzer.vercel.app/](https://microservices-dependency-analyzer.vercel.app/)

A graph database-backed web application built for the Wexa AI Take-Home Assignment. This application uses CognoDB (a Neo4j-compatible graph database) to model and analyze a complex microservices architecture.

## Why a Graph Database?

In modern service-oriented architectures, services frequently depend on other services, which depend on other services. When a developer makes a breaking change to a core service (or it goes offline), it's critical to know the **blast radius** (who is impacted).

**Relational Schema vs Graph Schema:**
In a relational schema, finding all transitive downstream dependencies requires recursive CTEs that are notoriously slow, difficult to write, and hard to maintain. A graph database natively stores these relationships. A "multi-hop traversal" to find all services up to 5 levels deep that depend on Service X is a simple, highly optimized Cypher query:
`MATCH (impacted:Service)-[:DEPENDS_ON*1..5]->(root:Service {id: $id})`

This makes a graph database the perfect tool for network analysis, dependency mapping, and impact assessment.

## Data Model

The application models Teams, Services, and Databases.

```mermaid
graph TD
    Team([Team]) -->|MAINTAINS| Service([Service])
    Service -->|DEPENDS_ON| Service
    Service -->|READS_FROM| Database([Database])
    Service -->|WRITES_TO| Database
```

**Nodes:**
- `Team` (properties: `id`, `name`)
- `Service` (properties: `id`, `name`, `status`)
- `Database` (properties: `id`, `name`, `type`)

**Relationships:**
- `(Team)-[:MAINTAINS]->(Service)`
- `(Service)-[:DEPENDS_ON {type: 'sync'|'async'}]->(Service)`
- `(Service)-[:READS_FROM]->(Database)`
- `(Service)-[:WRITES_TO]->(Database)`

## Setup and Run Instructions

### Prerequisites
- Node.js 18+ installed.
- A free CognoDB Cloud instance (https://console.cognodb.com/).

### 1. Database Setup
1. Create a free instance on CognoDB Cloud.
2. Copy your connection URI (`bolt+s://...`) and password.

### 2. Application Setup
Clone the repository and install dependencies:
```bash
npm install
```

### 3. Environment Variables
Create a `.env.local` file in the root directory (you can copy `.env.example`):
```env
NEO4J_URI=bolt+s://<instance-id>.databases.cognodb.cloud
NEO4J_USERNAME=cognodb
NEO4J_PASSWORD=<your_password>
```

### 4. Seed the Database
Run the seed script to populate your CognoDB instance with realistic microservices data:
```bash
npm run seed
```

### 5. Run the Application
Start the Next.js development server:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

## Main Queries Explained

The application relies on parameterized Cypher queries via the official `neo4j-driver`.

**1. Fetching all services (with their team):**
```cypher
MATCH (t:Team)-[:MAINTAINS]->(s:Service)
RETURN s.id AS id, s.name AS name, s.status AS status, t.name AS team
ORDER BY s.name
```

**2. Impact Analysis (Multi-hop traversal):**
This query takes a `$serviceId` parameter and finds both the upstream dependencies (what this service needs) and the downstream impact (who needs this service), traversing up to 5 hops deep.
```cypher
MATCH (root:Service {id: $serviceId})

// Downstream Impact
OPTIONAL MATCH (impacted:Service)-[:DEPENDS_ON*1..5]->(root)
OPTIONAL MATCH (tImpacted:Team)-[:MAINTAINS]->(impacted)

// Upstream Dependencies
OPTIONAL MATCH (root)-[:DEPENDS_ON*1..5]->(dep:Service)
OPTIONAL MATCH (tDep:Team)-[:MAINTAINS]->(dep)

// Databases
OPTIONAL MATCH (root)-[dbRel:READS_FROM|WRITES_TO]->(db:Database)

RETURN 
  root.name AS rootName,
  collect(DISTINCT { id: impacted.id, name: impacted.name, team: tImpacted.name }) AS impactedServices,
  collect(DISTINCT { id: dep.id, name: dep.name, team: tDep.name }) AS dependencies,
  collect(DISTINCT { id: db.id, name: db.name, type: db.type, relation: type(dbRel) }) AS databases
```
