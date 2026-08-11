import neo4j from 'neo4j-driver';
import dotenv from 'dotenv';

// Load from .env.local
dotenv.config({ path: '.env.local' });

const uri = process.env.NEO4J_URI;
const user = process.env.NEO4J_USERNAME || 'cognodb';
const password = process.env.NEO4J_PASSWORD;

if (!uri || !password) {
  console.error("Missing NEO4J_URI or NEO4J_PASSWORD. Please check your .env.local");
  process.exit(1);
}

const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
const session = driver.session();

const seedQuery = `
// Clear existing data
MATCH (n) DETACH DELETE n;

// Create Teams
CREATE (t1:Team {id: 't-1', name: 'Frontend Core'})
CREATE (t2:Team {id: 't-2', name: 'User Management'})
CREATE (t3:Team {id: 't-3', name: 'Payment Processing'})
CREATE (t4:Team {id: 't-4', name: 'Analytics Platform'})
CREATE (t5:Team {id: 't-5', name: 'Infrastructure'})

// Create Services
CREATE (s1:Service {id: 's-1', name: 'Web Gateway', status: 'online'})
CREATE (s2:Service {id: 's-2', name: 'Auth Service', status: 'online'})
CREATE (s3:Service {id: 's-3', name: 'User Profile Service', status: 'online'})
CREATE (s4:Service {id: 's-4', name: 'Payment Gateway', status: 'degraded'})
CREATE (s5:Service {id: 's-5', name: 'Invoice Generator', status: 'online'})
CREATE (s6:Service {id: 's-6', name: 'Data Ingestion API', status: 'online'})
CREATE (s7:Service {id: 's-7', name: 'Machine Learning Model', status: 'offline'})

// Create Databases
CREATE (d1:Database {id: 'd-1', name: 'Users DB (PostgreSQL)', type: 'postgres'})
CREATE (d2:Database {id: 'd-2', name: 'Payments Ledger (CognoDB)', type: 'graph'})
CREATE (d3:Database {id: 'd-3', name: 'Event Stream (Kafka)', type: 'queue'})

// Team Maintains Services
CREATE (t1)-[:MAINTAINS]->(s1)
CREATE (t2)-[:MAINTAINS]->(s2)
CREATE (t2)-[:MAINTAINS]->(s3)
CREATE (t3)-[:MAINTAINS]->(s4)
CREATE (t3)-[:MAINTAINS]->(s5)
CREATE (t4)-[:MAINTAINS]->(s6)
CREATE (t4)-[:MAINTAINS]->(s7)

// Service Dependencies (Multi-hop)
// Web Gateway depends on Auth, User Profile, and Payment
CREATE (s1)-[:DEPENDS_ON {type: 'sync'}]->(s2)
CREATE (s1)-[:DEPENDS_ON {type: 'sync'}]->(s3)
CREATE (s1)-[:DEPENDS_ON {type: 'sync'}]->(s4)

// User Profile depends on Auth
CREATE (s3)-[:DEPENDS_ON {type: 'sync'}]->(s2)

// Payment Gateway depends on Auth and Data Ingestion
CREATE (s4)-[:DEPENDS_ON {type: 'sync'}]->(s2)
CREATE (s4)-[:DEPENDS_ON {type: 'async'}]->(s6)

// Invoice depends on Payment
CREATE (s5)-[:DEPENDS_ON {type: 'sync'}]->(s4)

// Data Ingestion sends data to ML
CREATE (s6)-[:DEPENDS_ON {type: 'async'}]->(s7)

// Database relationships
CREATE (s2)-[:READS_FROM]->(d1)
CREATE (s2)-[:WRITES_TO]->(d1)

CREATE (s3)-[:READS_FROM]->(d1)
CREATE (s3)-[:WRITES_TO]->(d1)

CREATE (s4)-[:READS_FROM]->(d2)
CREATE (s4)-[:WRITES_TO]->(d2)

CREATE (s6)-[:WRITES_TO]->(d3)
CREATE (s7)-[:READS_FROM]->(d3)
`;

async function seed() {
  try {
    console.log("Starting seed script...");
    const statements = seedQuery.split(';').filter(stmt => stmt.trim() !== '');
    
    for (const stmt of statements) {
      await session.executeWrite(tx => tx.run(stmt));
    }
    
    console.log("Database seeded successfully!");
  } catch (error) {
    console.error("Error seeding database:", error);
  } finally {
    await session.close();
    await driver.close();
  }
}

seed();
