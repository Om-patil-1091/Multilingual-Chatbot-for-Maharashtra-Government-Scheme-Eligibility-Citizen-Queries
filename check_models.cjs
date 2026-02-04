
const https = require('https');
const fs = require('fs');

const apiKey = 'AIzaSyBqcCItqROu2nlBknTuIN1GG3TxhCbp3H4';
const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`;

https.get(url, (res) => {
    let data = '';
    res.on('data', (chunk) => {
        data += chunk;
    });
    res.on('end', () => {
        try {
            const json = JSON.parse(data);
            if (json.models) {
                const names = json.models.map(m => m.name).join('\n');
                fs.writeFileSync('models_list.txt', names);
                console.log('Written to models_list.txt');
            } else {
                console.log('No models found or error:', json);
            }
        } catch (e) {
            console.error('Error parsing JSON:', e);
        }
    });
}).on('error', (err) => {
    console.error('Error fetching models:', err);
});
