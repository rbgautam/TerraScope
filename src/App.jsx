import React, { useState, useEffect, useRef } from 'react'
import './App.css'

const API_BASE = '/api'

function App() {
  const [roverIP, setRoverIP] = useState('192.168.4.1')
  const [currentSpeed, setCurrentSpeed] = useState('medium')
  const [isMoving, setIsMoving] = useState(false)
  const [currentDirection, setCurrentDirection] = useState(null)
  const [connectionStatus, setConnectionStatus] = useState('disconnected')
  const [consoleOutput, setConsoleOutput] = useState(['Console ready...'])
  const [customCommand, setCustomCommand] = useState('')
  
  const heartbeatRef = useRef(null)
  const moveStateRef = useRef({ isMoving: false, direction: null, speed: 'medium' })

  // Update ref when state changes
  useEffect(() => {
    moveStateRef.current = { isMoving, direction: currentDirection, speed: currentSpeed }
  }, [isMoving, currentDirection, currentSpeed])

  const getSpeedValue = (speed) => {
    switch (speed) {
      case 'slow': return 0.2
      case 'medium': return 0.3
      case 'fast': return 0.5
      default: return 0.3
    }
  }

  const getMovementCommand = (direction, speed) => {
    const speedValue = getSpeedValue(speed)
    
    switch (direction) {
      case 'forward':
        return { T: 1, L: speedValue, R: speedValue }
      case 'backward':
        return { T: 1, L: -speedValue, R: -speedValue }
      case 'left':
        return { T: 1, L: -speedValue, R: speedValue }
      case 'right':
        return { T: 1, L: speedValue, R: -speedValue }
      default:
        return { T: 1, L: 0, R: 0 }
    }
  }

  const logToConsole = (message) => {
    const timestamp = new Date().toLocaleTimeString()
    const logEntry = `[${timestamp}] ${message}`
    setConsoleOutput(prev => [...prev.slice(-99), logEntry])
  }

  const sendCommand = async (command) => {
    try {
      const response = await fetch(`${API_BASE}/rover-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command })
      })

      const data = await response.json()
      
      if (data.success) {
        setConnectionStatus('connected')
        logToConsole(`Command sent: ${JSON.stringify(command)}`)
        return true
      } else {
        setConnectionStatus('disconnected')
        logToConsole(`Command failed: ${data.message}`)
        return false
      }
    } catch (error) {
      setConnectionStatus('disconnected')
      logToConsole(`Network error: ${error.message}`)
      return false
    }
  }

  const updateIP = async () => {
    if (!roverIP.trim()) {
      logToConsole('Please enter a valid IP address')
      return
    }

    try {
      const response = await fetch(`${API_BASE}/set-ip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip: roverIP })
      })

      const data = await response.json()
      
      if (data.success) {
        logToConsole(`IP address updated to: ${data.ip}`)
        // Test connection with a stop command
        await sendCommand({ T: 1, L: 0, R: 0 })
      } else {
        logToConsole('Error updating IP: ' + data.message)
      }
    } catch (error) {
      logToConsole('Error updating IP: ' + error.message)
      setConnectionStatus('disconnected')
    }
  }

  const setSpeed = (speed) => {
    setCurrentSpeed(speed)
    logToConsole(`Speed set to: ${speed.toUpperCase()}`)
    
    // If currently moving, update the movement with new speed
    if (moveStateRef.current.isMoving && moveStateRef.current.direction) {
      const newCommand = getMovementCommand(moveStateRef.current.direction, speed)
      sendCommand(newCommand)
    }
  }

  const startMovement = (direction) => {
    if (isMoving && currentDirection === direction) return

    stopMovement() // Stop any current movement
    
    setIsMoving(true)
    setCurrentDirection(direction)
    
    const command = getMovementCommand(direction, currentSpeed)
    sendCommand(command)
    
    // Set up heartbeat to send commands every 2 seconds
    heartbeatRef.current = setInterval(() => {
      const state = moveStateRef.current
      if (state.isMoving && state.direction) {
        const heartbeatCommand = getMovementCommand(state.direction, state.speed)
        sendCommand(heartbeatCommand)
      }
    }, 2000)
    
    logToConsole(`Started moving: ${direction.toUpperCase()}`)
  }

  const stopMovement = () => {
    if (!isMoving) return
    
    setIsMoving(false)
    setCurrentDirection(null)
    
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current)
      heartbeatRef.current = null
    }
    
    const stopCommand = { T: 1, L: 0, R: 0 }
    sendCommand(stopCommand)
    logToConsole('Movement stopped')
  }

  const sendCustomCommand = async () => {
    if (!customCommand.trim()) {
      logToConsole('Please enter a JSON command')
      return
    }
    
    try {
      const command = JSON.parse(customCommand)
      await sendCommand(command)
      setCustomCommand('')
    } catch (error) {
      logToConsole('Invalid JSON format: ' + error.message)
    }
  }

  // Load current IP on mount
  useEffect(() => {
    const loadCurrentIP = async () => {
      try {
        const response = await fetch(`${API_BASE}/get-ip`)
        const data = await response.json()
        setRoverIP(data.ip)
      } catch (error) {
        logToConsole('Error loading current IP: ' + error.message)
      }
    }
    loadCurrentIP()
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current)
      }
    }
  }, [])

  return (
    <div className="app">
      <header className="header">
        <h1>🚗 UGV Tank Rover Control</h1>
      </header>

      <div className="control-panel">
        {/* IP Address Configuration */}
        <section className="ip-section">
          <h3>Rover Connection</h3>
          <div className="ip-input-group">
            <label htmlFor="rover-ip">Rover IP Address:</label>
            <input
              type="text"
              id="rover-ip"
              value={roverIP}
              onChange={(e) => setRoverIP(e.target.value)}
              placeholder="192.168.4.1"
            />
            <button onClick={updateIP}>Update IP</button>
          </div>
          <div className="connection-status">
            <span className={`status-indicator ${connectionStatus}`}>●</span>
            <span>{connectionStatus === 'connected' ? 'Connected' : 'Disconnected'}</span>
          </div>
        </section>

        {/* Speed Control */}
        <section className="speed-section">
          <h3>Speed Control</h3>
          <div className="speed-buttons">
            {['slow', 'medium', 'fast'].map(speed => (
              <button
                key={speed}
                className={`speed-btn ${currentSpeed === speed ? 'active' : ''}`}
                onClick={() => setSpeed(speed)}
              >
                {speed.toUpperCase()}
              </button>
            ))}
          </div>
        </section>

        {/* Movement Controls */}
        <section className="movement-section">
          <h3>Movement Controls</h3>
          <div className="control-grid">
            <div className="control-row">
              <button
                className="control-btn"
                onMouseDown={() => startMovement('forward')}
                onMouseUp={stopMovement}
                onMouseLeave={stopMovement}
                onTouchStart={() => startMovement('forward')}
                onTouchEnd={stopMovement}
              >
                <span className="arrow">↑</span>
                <span className="label">FORWARD</span>
              </button>
            </div>
            <div className="control-row">
              <button
                className="control-btn"
                onMouseDown={() => startMovement('left')}
                onMouseUp={stopMovement}
                onMouseLeave={stopMovement}
                onTouchStart={() => startMovement('left')}
                onTouchEnd={stopMovement}
              >
                <span className="arrow">←</span>
                <span className="label">LEFT</span>
              </button>
              <button className="control-btn stop-btn" onClick={stopMovement}>
                <span className="label">STOP</span>
              </button>
              <button
                className="control-btn"
                onMouseDown={() => startMovement('right')}
                onMouseUp={stopMovement}
                onMouseLeave={stopMovement}
                onTouchStart={() => startMovement('right')}
                onTouchEnd={stopMovement}
              >
                <span className="arrow">→</span>
                <span className="label">RIGHT</span>
              </button>
            </div>
            <div className="control-row">
              <button
                className="control-btn"
                onMouseDown={() => startMovement('backward')}
                onMouseUp={stopMovement}
                onMouseLeave={stopMovement}
                onTouchStart={() => startMovement('backward')}
                onTouchEnd={stopMovement}
              >
                <span className="arrow">↓</span>
                <span className="label">BACKWARD</span>
              </button>
            </div>
          </div>
        </section>

        {/* Command Console */}
        <section className="console-section">
          <h3>Command Console</h3>
          <div className="console">
            {consoleOutput.map((line, index) => (
              <div key={index}>{line}</div>
            ))}
          </div>
          <div className="custom-command">
            <input
              type="text"
              value={customCommand}
              onChange={(e) => setCustomCommand(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && sendCustomCommand()}
              placeholder='{"T":1,"L":0.3,"R":0.3}'
            />
            <button onClick={sendCustomCommand}>Send Custom Command</button>
          </div>
        </section>
      </div>
    </div>
  )
}

export default App