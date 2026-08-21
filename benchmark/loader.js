import neo4j from 'neo4j-driver';
import fs from 'fs';
import csv from 'csv-parser';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const uri = process.env.NEO4J_URI;
const user = process.env.NEO4J_USERNAME;
const password = process.env.NEO4J_PASSWORD;

if (!uri || !password) {
    console.error("Missing NEO4J_URI or NEO4J_PASSWORD in .env.local");
    process.exit(1);
}

const driver = neo4j.driver(uri, neo4j.auth.basic(user, password), {
    maxConnectionPoolSize: 50,
});

const DATASET_FILE = './benchmark/dataset.csv';
const BATCH_SIZE = 5000;

async function runLoader() {
    console.log(`Connecting to ${uri}...`);
    const session = driver.session();
    
    try {
        console.log("Creating unique constraint on Node(id)...");
        await session.run('CREATE CONSTRAINT IF NOT EXISTS FOR (n:Node) REQUIRE n.id IS UNIQUE');
        console.log("Creating index on Node(cluster)...");
        await session.run('CREATE INDEX node_cluster_idx IF NOT EXISTS FOR (n:Node) ON (n.cluster)');
    } catch (e) {
        console.log("Constraint or index might already exist or not supported by this DB tier:", e.message);
    } finally {
        await session.close();
    }

    const uniqueNodes = new Set();
    const edges = [];

    console.log(`Reading dataset from ${DATASET_FILE}...`);
    await new Promise((resolve, reject) => {
        fs.createReadStream(DATASET_FILE)
            .pipe(csv())
            .on('data', (row) => {
                uniqueNodes.add(row.from);
                uniqueNodes.add(row.to);
                edges.push({ from: row.from, to: row.to });
            })
            .on('end', resolve)
            .on('error', reject);
    });

    const nodes = Array.from(uniqueNodes).map(id => ({ id }));
    
    console.log(`Starting ingest for ${nodes.length} nodes and ${edges.length} relationships.`);
    const startTime = Date.now();
    let nodesStartTime = Date.now();

    // 1. Ingest Nodes
    for (let i = 0; i < nodes.length; i += BATCH_SIZE) {
        const batch = nodes.slice(i, i + BATCH_SIZE);
        const session = driver.session();
        try {
            await session.run(
                `UNWIND $batch AS row MERGE (n:Node {id: row.id}) SET n.cluster = toInteger(row.id) % 10`,
                { batch }
            );
            process.stdout.write(`\rIngested ${Math.min(i + BATCH_SIZE, nodes.length)} / ${nodes.length} nodes`);
        } finally {
            await session.close();
        }
    }
    
    const nodesEndTime = Date.now();
    const nodesDuration = (nodesEndTime - nodesStartTime) / 1000;
    console.log(`\nNode ingestion finished in ${nodesDuration.toFixed(2)}s. Throughput: ${(nodes.length / nodesDuration).toFixed(2)} nodes/sec`);

    // 2. Ingest Relationships
    let edgesStartTime = Date.now();
    for (let i = 0; i < edges.length; i += BATCH_SIZE) {
        const batch = edges.slice(i, i + BATCH_SIZE);
        const session = driver.session();
        try {
            await session.run(
                `UNWIND $batch AS row 
                 MATCH (a:Node {id: row.from}), (b:Node {id: row.to})
                 MERGE (a)-[:RELATES_TO]->(b)`,
                { batch }
            );
            process.stdout.write(`\rIngested ${Math.min(i + BATCH_SIZE, edges.length)} / ${edges.length} relationships`);
        } finally {
            await session.close();
        }
    }

    const edgesEndTime = Date.now();
    const edgesDuration = (edgesEndTime - edgesStartTime) / 1000;
    const totalDuration = (edgesEndTime - startTime) / 1000;

    console.log(`\nRelationship ingestion finished in ${edgesDuration.toFixed(2)}s. Throughput: ${(edges.length / edgesDuration).toFixed(2)} rels/sec`);
    console.log(`Total load wall-clock time: ${totalDuration.toFixed(2)}s`);

    await driver.close();
}

runLoader().catch(console.error);
