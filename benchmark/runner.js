import neo4j from 'neo4j-driver';
import dotenv from 'dotenv';
import fs from 'fs';
import csv from 'csv-parser';

dotenv.config({ path: '.env.local' });

const uri = process.env.NEO4J_URI;
const user = process.env.NEO4J_USERNAME;
const password = process.env.NEO4J_PASSWORD;

if (!uri || !password) {
    console.error("Missing NEO4J_URI or NEO4J_PASSWORD in .env.local");
    process.exit(1);
}

const driver = neo4j.driver(uri, neo4j.auth.basic(user, password), {
    maxConnectionPoolSize: 100,
});

const ITERATIONS = 100;
const WARMUP = 10;
const MIXED_CONCURRENCY = 20;
const MIXED_DURATION_SEC = 10;
const DATASET_FILE = './benchmark/dataset.csv';

// Helpers for percentiles
function p50(arr) {
    const sorted = arr.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.5)];
}

function p95(arr) {
    const sorted = arr.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.95)];
}

async function getRandomNodes(session, limit) {
    const result = await session.run(`
        MATCH (n:Node)
        WITH n ORDER BY rand()
        LIMIT $limit
        RETURN n.id AS id
    `, { limit });
    return result.records.map(r => r.get('id'));
}

async function runBenchmark(name, query, paramsFactory, session, iterations = ITERATIONS, warmup = WARMUP) {
    console.log(`\n--- Running: ${name} ---`);
    
    // Warmup
    for (let i = 0; i < warmup; i++) {
        await session.run(query, paramsFactory());
    }

    const latencies = [];
    
    // Measured runs
    for (let i = 0; i < iterations; i++) {
        const params = paramsFactory();
        const start = Date.now();
        await session.run(query, params);
        const end = Date.now();
        latencies.push(end - start);
        process.stdout.write(`\rProgress: ${i + 1}/${iterations}`);
    }
    
    console.log(`\nResult for ${name}: p50 = ${p50(latencies)}ms, p95 = ${p95(latencies)}ms`);
}

async function runMixedWorkload(driver, durationSec, concurrency) {
    console.log(`\n--- Running Mixed Workload (${concurrency} concurrent clients for ${durationSec}s) ---`);
    
    let running = true;
    let queriesCompleted = 0;
    
    const worker = async (id) => {
        const session = driver.session();
        try {
            while (running) {
                // Randomly read or write (80% read, 20% write)
                if (Math.random() < 0.8) {
                    // Read: 1-hop traversal from a random ID (simulated by random number)
                    await session.run(`MATCH (n:Node {id: toString(toInteger(rand() * 1000))})-[:RELATES_TO]->(m) RETURN count(m)`);
                } else {
                    // Write: Update property
                    await session.run(`MATCH (n:Node {id: toString(toInteger(rand() * 1000))}) SET n.lastSeen = timestamp()`);
                }
                queriesCompleted++;
            }
        } finally {
            await session.close();
        }
    };

    const workers = [];
    for (let i = 0; i < concurrency; i++) {
        workers.push(worker(i));
    }

    await new Promise(resolve => setTimeout(resolve, durationSec * 1000));
    running = false;
    
    await Promise.all(workers);
    
    const throughput = queriesCompleted / durationSec;
    console.log(`Mixed Workload Result: ${throughput.toFixed(2)} queries/sec (sustained)`);
}

async function main() {
    console.log(`Connected to database. Setting up random nodes...`);
    const session = driver.session();
    
    let randomNodeIds = [];
    try {
        randomNodeIds = await getRandomNodes(session, ITERATIONS + WARMUP);
    } catch(e) {
        console.error("Failed to fetch random nodes. Did you load the data first?", e);
        process.exit(1);
    }

    let nodeIdx = 0;
    const nextNode = () => {
        const id = randomNodeIds[nodeIdx % randomNodeIds.length];
        nodeIdx++;
        return id;
    };

    try {
        // Traversals
        await runBenchmark('1-hop Traversal', 
            `MATCH (n:Node {id: $id})-[:RELATES_TO]->(m) RETURN count(m)`, 
            () => ({ id: nextNode() }), session);

        await runBenchmark('2-hop Traversal', 
            `MATCH (n:Node {id: $id})-[:RELATES_TO*2]->(m) RETURN count(m)`, 
            () => ({ id: nextNode() }), session);

        await runBenchmark('3-hop Traversal', 
            `MATCH (n:Node {id: $id})-[:RELATES_TO*3]->(m) RETURN count(m)`, 
            () => ({ id: nextNode() }), session);

        // Lookups
        await runBenchmark('Point Lookup (Indexed ID)', 
            `MATCH (n:Node {id: $id}) RETURN n`, 
            () => ({ id: nextNode() }), session);

        await runBenchmark('Filtered Lookup (Indexed Property)', 
            `MATCH (n:Node {cluster: $cluster}) RETURN count(n)`, 
            () => ({ cluster: Math.floor(Math.random() * 10) }), session);

        // Aggregations
        await runBenchmark('Aggregation (Group by cluster)', 
            `MATCH (n:Node) RETURN n.cluster, count(n) AS cnt ORDER BY cnt DESC`, 
            () => ({}), session);
            
    } finally {
        await session.close();
    }

    // Mixed Workload
    await runMixedWorkload(driver, MIXED_DURATION_SEC, MIXED_CONCURRENCY);

    // Footprint
    console.log(`\n--- Footprint ---`);
    console.log(`To observe resource usage (stored data size, memory), please check the respective database's Cloud Console or metrics dashboard. This is platform-dependent and usually not queryable from a client driver.`);

    await driver.close();
}

main().catch(console.error);
