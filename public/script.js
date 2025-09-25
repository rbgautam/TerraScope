class RoverController {
    constructor() {
        this.currentSpeed = 'medium';
        this.isMoving = false;
        this.currentCommand = null;
        this.heartbeatInterval = null;
        this.init();
    }

    init() {
        this.bindEvents();
        this.loadCurrentIP();
        this.logToConsole('Rover controller initialized');
    }

    bindEvents() {
        // IP address update
        document.getElementById('update-ip-btn').addEventListener('click', () => {
            this.updateIP();
        });

        // Speed buttons
        document.querySelectorAll('.speed-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.setSpeed(e.target.dataset.speed);
            });
        });

        // Movement buttons
        document.getElementById('forward-btn').addEventListener('mousedown', () => this.startMovement('forward'));
        document.getElementById('backward-btn').addEventListener('mousedown', () => this.startMovement('backward'));
        document.getElementById('left-btn').addEventListener('mousedown', () => this.startMovement('left'));
        document.getElementById('right-btn').addEventListener('mousedown', () => this.startMovement('right'));
        document.getElementById('stop-btn').addEventListener('click', () => this.stopMovement());

        // Stop movement when mouse is released or leaves button
        ['forward-btn', 'backward-btn', 'left-btn', 'right-btn'].forEach(id => {
            const btn = document.getElementById(id);
            btn.addEventListener('mouseup', () => this.stopMovement());
            btn.addEventListener('mouseleave', () => this.stopMovement());
        });

        // Custom command
        document.getElementById('send-custom-btn').addEventListener('click', () => {
            this.sendCustomCommand();
        });

        // Enter key for custom command
        document.getElementById('custom-json').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.sendCustomCommand();
            }
        });
    }

    async loadCurrentIP() {
        try {
            const response = await fetch('/api/get-ip');
            const data = await response.json();
            document.getElementById('rover-ip').value = data.ip;
        } catch (error) {
            this.logToConsole('Error loading current IP: ' + error.message);
        }
    }

    async updateIP() {
        const ipInput = document.getElementById('rover-ip');
        const newIP = ipInput.value.trim();

        if (!newIP) {
            this.logToConsole('Please enter a valid IP address');
            return;
        }

        try {
            const response = await fetch('/api/set-ip', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ ip: newIP })
            });

            const data = await response.json();
            
            if (data.success) {
                this.logToConsole(`IP address updated to: ${data.ip}`);
                this.updateConnectionStatus(true);
            } else {
                this.logToConsole('Error updating IP: ' + data.message);
            }
        } catch (error) {
            this.logToConsole('Error updating IP: ' + error.message);
            this.updateConnectionStatus(false);
        }
    }

    setSpeed(speed) {
        this.currentSpeed = speed;
        
        // Update active button
        document.querySelectorAll('.speed-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-speed="${speed}"]`).classList.add('active');
        
        this.logToConsole(`Speed set to: ${speed.toUpperCase()}`);
    }

    getSpeedValue() {
        switch (this.currentSpeed) {
            case 'slow': return 50;
            case 'medium': return 100;
            case 'fast': return 150;
            default: return 100;
        }
    }

    startMovement(direction) {
        if (this.isMoving && this.currentCommand === direction) {
            return; // Already moving in this direction
        }

        this.stopMovement(); // Stop any current movement
        this.isMoving = true;
        this.currentCommand = direction;
        
        const command = this.getMovementCommand(direction);
        this.sendCommand(command);
        
        // Set up heartbeat to keep sending commands every 2 seconds
        this.heartbeatInterval = setInterval(() => {
            if (this.isMoving) {
                this.sendCommand(command);
            }
        }, 2000);
        
        this.logToConsole(`Started moving: ${direction.toUpperCase()}`);
    }

    stopMovement() {
        if (!this.isMoving) return;
        
        this.isMoving = false;
        this.currentCommand = null;
        
        if (this.heartbeatInterval) {
            clearInterval(this.heartbeatInterval);
            this.heartbeatInterval = null;
        }
        
        const stopCommand = { T: 1, L: 0, R: 0 };
        this.sendCommand(stopCommand);
        this.logToConsole('Movement stopped');
    }

    getMovementCommand(direction) {
        const speed = this.getSpeedValue();
        
        switch (direction) {
            case 'forward':
                return { T: 1, L: speed, R: speed };
            case 'backward':
                return { T: 1, L: -speed, R: -speed };
            case 'left':
                return { T: 1, L: -speed, R: speed };
            case 'right':
                return { T: 1, L: speed, R: -speed };
            default:
                return { T: 1, L: 0, R: 0 };
        }
    }

    async sendCommand(command) {
        try {
            const response = await fetch('/api/rover-command', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ command })
            });

            const data = await response.json();
            
            if (data.success) {
                this.updateConnectionStatus(true);
                this.logToConsole(`Command sent: ${JSON.stringify(command)}`);
            } else {
                this.updateConnectionStatus(false);
                this.logToConsole(`Command failed: ${data.message}`);
            }
        } catch (error) {
            this.updateConnectionStatus(false);
            this.logToConsole(`Network error: ${error.message}`);
        }
    }

    async sendCustomCommand() {
        const customInput = document.getElementById('custom-json');
        const commandText = customInput.value.trim();
        
        if (!commandText) {
            this.logToConsole('Please enter a JSON command');
            return;
        }
        
        try {
            const command = JSON.parse(commandText);
            await this.sendCommand(command);
            customInput.value = '';
        } catch (error) {
            this.logToConsole('Invalid JSON format: ' + error.message);
        }
    }

    updateConnectionStatus(connected) {
        const indicator = document.getElementById('status-indicator');
        const text = document.getElementById('status-text');
        
        if (connected) {
            indicator.textContent = '●';
            indicator.classList.add('connected');
            text.textContent = 'Connected';
        } else {
            indicator.textContent = '●';
            indicator.classList.remove('connected');
            text.textContent = 'Disconnected';
        }
    }

    logToConsole(message) {
        const console = document.getElementById('console-output');
        const timestamp = new Date().toLocaleTimeString();
        const logEntry = `[${timestamp}] ${message}`;
        
        console.innerHTML += logEntry + '<br>';
        console.scrollTop = console.scrollHeight;
        
        // Keep only last 100 lines
        const lines = console.innerHTML.split('<br>');
        if (lines.length > 100) {
            console.innerHTML = lines.slice(-100).join('<br>');
        }
    }
}

// Initialize the rover controller when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.roverController = new RoverController();
});