const test = async () => {
    try {
        const response = await fetch('http://localhost:5000/api/preprocess', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                dataset: [{ a: 1, b: 2 }],
                config: { targetColumn: null, topK: 10, engineerFeatures: false }
            })
        });
        const text = await response.text();
        console.log("Status:", response.status);
        console.log("Response:", text.substring(0, 200));
    } catch (e) {
        console.error("Fetch failed", e);
    }
}
test();
