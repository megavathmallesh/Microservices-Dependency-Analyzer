# Graph Database Cloud Benchmark Suite

This repository contains an automated benchmark suite to compare managed graph database cloud platforms, including CognoDB Cloud. It measures ingestion throughput, multi-hop traversal latencies, lookup latencies, aggregations, and mixed-workload concurrency.

This suite is designed to fulfill the requirements of the Wexa AI Take-Home Assignment.

## 📊 Methodology & Fairness

**Dataset:**
- We use a subset of the public [SNAP email-Enron network](https://snap.stanford.edu/data/email-Enron.html) dataset. 
- **Size:** ~36,692 nodes, ~183,831 relationships (deduplicated).
- This size was carefully chosen to securely fit within the burstable 0.5 vCPU / 256 MB RAM / 1 GB disk limits of the CognoDB free tier and equivalent free tiers of other providers.

**Resource Parity:**
All databases must be benchmarked on their equivalent free/entry tiers. Since CognoDB provides 0.5 vCPU and 256MB RAM, we restrict comparisons strictly to tiers with matching or very close hardware specifications to ensure no database gets a hardware advantage.

**Measurement Rigor:**
- **Warm-up:** Every read workload is preceded by 10 warm-up iterations.
- **Iterations:** Metrics (p50, p95) are calculated over 100 iterations per query from randomly selected start nodes.
- **Client Locality:** The benchmark client runs locally. It is recommended to deploy instances in the same region as your client (e.g., `us-east-1`) to minimize network variance.

## 🚀 Setup & Reproducibility

### Prerequisites
- Node.js 18+
- Accounts for the databases you wish to test (e.g., CognoDB Cloud, Neo4j AuraDB Free, Memgraph Cloud).

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Credentials
Create a `.env.local` file in the root of the project:
```env
# Point this to the database you are currently benchmarking
NEO4J_URI=bolt+s://<instance-id>.databases.cognodb.cloud
NEO4J_USERNAME=cognodb
NEO4J_PASSWORD=your_password
```

### 3. Run the Benchmark

The benchmark is fully automated. Run the following command to download the dataset, ingest it into your configured database, and execute the workloads:
```bash
npm run benchmark
```

*Note: You can run individual phases using `npm run download`, `npm run load`, or `npm run run`.*

---

## 📈 Results Matrix

*Note: Run `npm run benchmark` against each platform and record the results here. Hardware specs must match as closely as possible.*

| Metric | CognoDB Cloud | DB 2 (e.g. AuraDB) | DB 3 (e.g. Memgraph) | DB 4 | DB 5 |
|--------|---------------|--------------------|----------------------|------|------|
| **Specs** | 0.5 vCPU, 256MB RAM | [Specify] | [Specify] | [Specify] | [Specify] |
| **Data loading** (Nodes/s) | | | | | |
| **Data loading** (Rels/s) | | | | | |
| **Data loading** (Wall-clock) | | | | | |
| **Traversals** (1-hop p50/p95) | | | | | |
| **Traversals** (2-hop p50/p95) | | | | | |
| **Traversals** (3-hop p50/p95) | | | | | |
| **Lookups** (Point p50/p95) | | | | | |
| **Lookups** (Filtered p50/p95)| | | | | |
| **Aggregations** (p50/p95) | | | | | |
| **Mixed Workload** (q/sec) | | | | | |
| **Footprint** (observable data)| | | | | |

---

## 🔬 Analysis & Caveats

### Analysis
*[Candidate to fill in after running the benchmarks: Write a short section explaining what the numbers show and why the platforms differ. Example: "Platform A excels at multi-hop traversals due to native graph storage, while Platform B shows higher ingestion throughput..."]*

### Known Caveats
- **Network Variance:** Since this script connects to cloud instances over the public internet, latency measurements include network RTT. To mitigate this, ensure the client machine is geographically close to the deployed cloud regions.
- **Free-Tier Throttling:** Some platforms dynamically throttle CPU on free tiers after sustained bursts (e.g., during the loading phase). This can cause the 3-hop or mixed workloads to perform artificially poorly if run immediately after loading.
- **Index differences:** While a constraint implicitly creates an index on CognoDB/Neo4j, different platforms might use different B-Tree implementations affecting point lookup speed.
