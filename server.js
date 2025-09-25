const express = require('express');
const axios = require('axios');
const path = require('path');
const net = require('net');

const app = express();
const PORT = 5000;

app.use(express.json());

// Serve React build files
app.use(express.static('dist'));

// Store current rover IP address
let roverIP = '192.168.4.1';

// Secure IP validation function to prevent SSRF attacks
const isValidLocalIP = (ip) => {
    // First check if it's a valid IPv4 address
    if (!net.isIPv4(ip)) {
        return false;
    }
    
    // Check if IP is in allowed local ranges
    const parts = ip.split('.').map(Number);
    
    // 192.168.0.0/16 (192.168.0.0 to 192.168.255.255)
    if (parts[0] === 192 && parts[1] === 168) {
        return true;
    }
    
    // 10.0.0.0/8 (10.0.0.0 to 10.255.255.255)
    if (parts[0] === 10) {
        return true;
    }
    
    // 172.16.0.0/12 (172.16.0.0 to 172.31.255.255)
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) {
        return true;
    }
    
    // 127.0.0.0/8 (127.0.0.0 to 127.255.255.255) - localhost
    if (parts[0] === 127) {
        return true;
    }
    
    return false;
};

// API endpoint to update rover IP address
app.post('/api/set-ip', (req, res) => {
    const { ip } = req.body;
    
    if (!ip || !ip.trim()) {
        return res.status(400).json({ success: false, message: 'IP address is required' });
    }
    
    const trimmedIP = ip.trim();
    
    if (!isValidLocalIP(trimmedIP)) {
        return res.status(400).json({ 
            success: false, 
            message: 'Only valid local network IP addresses are allowed (192.168.x.x, 10.x.x.x, 172.16-31.x.x, 127.x.x.x)' 
        });
    }
    
    roverIP = trimmedIP;
    res.json({ success: true, message: 'IP address updated', ip: roverIP });
});

// API endpoint to get current rover IP
app.get('/api/get-ip', (req, res) => {
    res.json({ ip: roverIP });
});

// API endpoint to send commands to rover
app.post('/api/rover-command', async (req, res) => {
    const { command } = req.body;
    
    if (!command) {
        return res.status(400).json({ success: false, message: 'No command provided' });
    }

    try {
        // Validate rover IP before making request
        if (!isValidLocalIP(roverIP)) {
            return res.status(400).json({ 
                success: false, 
                message: 'Invalid rover IP address configured' 
            });
        }
        
        // Construct URL safely using URL class
        const url = new URL(`http://${roverIP}/js`);
        url.searchParams.set('json', JSON.stringify(command));
        
        console.log(`Sending command to rover: ${url.toString()}`);
        
        const response = await axios.get(url.toString(), { timeout: 5000 });
        
        res.json({ 
            success: true, 
            message: 'Command sent successfully',
            response: response.data 
        });
    } catch (error) {
        console.error('Error sending command to rover:', error.message);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to send command to rover',
            error: error.message 
        });
    }
});

// Serve React app for root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`UGV Rover Control Server running on http://0.0.0.0:${PORT}`);
});