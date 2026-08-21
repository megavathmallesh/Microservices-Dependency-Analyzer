import https from 'https';
import fs from 'fs';
import zlib from 'zlib';
import readline from 'readline';

// Using the SNAP email-Enron dataset which has ~367k relationships (fits the 100k-500k range)
const DATASET_URL = 'https://snap.stanford.edu/data/email-Enron.txt.gz';
const OUTPUT_FILE = './benchmark/dataset.csv';

console.log(`Downloading dataset from ${DATASET_URL}...`);

https.get(DATASET_URL, (response) => {
    if (response.statusCode !== 200) {
        console.error(`Failed to download dataset. Status code: ${response.statusCode}`);
        process.exit(1);
    }

    const gunzip = zlib.createGunzip();
    const rl = readline.createInterface({
        input: response.pipe(gunzip),
        crlfDelay: Infinity
    });

    const writeStream = fs.createWriteStream(OUTPUT_FILE);
    writeStream.write('from,to\n'); // CSV Header

    let edgeCount = 0;
    let nodeSet = new Set();

    rl.on('line', (line) => {
        if (!line.startsWith('#')) {
            const parts = line.trim().split(/\s+/);
            if (parts.length === 2) {
                const from = parts[0];
                const to = parts[1];
                writeStream.write(`${from},${to}\n`);
                nodeSet.add(from);
                nodeSet.add(to);
                edgeCount++;
            }
        }
    });

    rl.on('close', () => {
        writeStream.end();
        console.log(`Dataset downloaded and parsed successfully!`);
        console.log(`Saved to ${OUTPUT_FILE}`);
        console.log(`Total Nodes: ${nodeSet.size}`);
        console.log(`Total Relationships: ${edgeCount}`);
    });
}).on('error', (err) => {
    console.error('Error downloading dataset:', err.message);
});
