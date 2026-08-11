import { NextResponse } from 'next/server';
import driver from '@/lib/neo4j';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const serviceId = searchParams.get('serviceId');

  if (!serviceId) {
    return NextResponse.json({ error: 'serviceId is required' }, { status: 400 });
  }

  const session = driver.session();
  try {
    // We run a single query to get both downstream impact (who depends on this)
    // and upstream dependencies (what this depends on).
    const result = await session.executeRead(tx =>
      tx.run(
        `
        MATCH (root:Service {id: $serviceId})
        
        // Find things that transitively depend on the root (Impact)
        OPTIONAL MATCH (impacted:Service)-[:DEPENDS_ON*1..5]->(root)
        OPTIONAL MATCH (tImpacted:Team)-[:MAINTAINS]->(impacted)
        
        // Find things the root transitively depends on (Dependencies)
        OPTIONAL MATCH (root)-[:DEPENDS_ON*1..5]->(dep:Service)
        OPTIONAL MATCH (tDep:Team)-[:MAINTAINS]->(dep)
        
        // Find databases used by the root
        OPTIONAL MATCH (root)-[dbRel:READS_FROM|WRITES_TO]->(db:Database)
        
        RETURN 
          root.name AS rootName,
          collect(DISTINCT { id: impacted.id, name: impacted.name, team: tImpacted.name }) AS impactedServices,
          collect(DISTINCT { id: dep.id, name: dep.name, team: tDep.name }) AS dependencies,
          collect(DISTINCT { id: db.id, name: db.name, type: db.type, relation: type(dbRel) }) AS databases
        `,
        { serviceId }
      )
    );

    if (result.records.length === 0) {
      return NextResponse.json({ error: 'Service not found' }, { status: 404 });
    }

    const record = result.records[0];
    const impactData = {
      rootName: record.get('rootName'),
      // Filter out nulls from the optional matches
      impactedServices: record.get('impactedServices').filter((s: any) => s.id !== null),
      dependencies: record.get('dependencies').filter((s: any) => s.id !== null),
      databases: record.get('databases').filter((d: any) => d.id !== null)
    };

    return NextResponse.json(impactData);
  } catch (error) {
    console.error('Failed to fetch impact analysis', error);
    return NextResponse.json({ error: 'Failed to perform impact analysis' }, { status: 500 });
  } finally {
    await session.close();
  }
}
