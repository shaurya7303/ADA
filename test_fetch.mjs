import http from 'http';

async function testFetch() {
    try {
        // Register user to get token
        const regRes = await fetch('http://localhost:5000/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Test User', email: 'testfetch3@example.com', password: 'password' })
        });

        let token = '';
        if (regRes.ok || regRes.status === 400) {
            const loginRes = await fetch('http://localhost:5000/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: 'testfetch3@example.com', password: 'password' })
            });
            const data = await loginRes.json();
            token = data.token;
        }

        console.log("Token:", token);

        // Generate 6MB string
        const largeString = 'a'.repeat(6 * 1024 * 1024);

        console.log("Sending PUT request with 6MB payload...");
        const putRes = await fetch('http://localhost:5000/api/auth/profile', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ name: 'Test User', email: 'testfetch3@example.com', avatar: largeString })
        });

        console.log("PUT status:", putRes.status);
        const putData = await putRes.text();
        console.log("PUT response:", putData);

    } catch (e) {
        console.error("Error during fetch test:", e);
    }
}
testFetch();
