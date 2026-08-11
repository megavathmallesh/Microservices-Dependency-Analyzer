import { NextResponse } from 'next/server';
import driver from '@/lib/neo4j';

export async function GET() {
  const session = driver.session();
  try {
    const result = await session.executeRead(tx => 
      tx.run(`
        MATCH (t:Team)-[:MAINTAINS]->(s:Service)
        RETURN s.id AS id, s.name AS name, s.status AS status, t.name AS team
        ORDER BY s.name
      `)
    );

    const services = result.records.map(record => ({
      id: record.get('id'),
      name: record.get('name'),
      status: record.get('status'),
      team: record.get('team'),
    }));

    return NextResponse.json({ services });
  } catch (error) {
    console.error('Failed to fetch services', error);
    return NextResponse.json({ error: 'Failed to fetch services' }, { status: 500 });
  } finally {
    await session.close();
  }
}
