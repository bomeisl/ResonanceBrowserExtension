console.log('Popup.js starting...');

// Default API URL - CHANGE THIS TO YOUR ACTUAL USERNAME
const DEFAULT_API_URL = 'https://kbomeisl.pythonanywhere.com/api';

// Debug function
function debug(message) {
  console.log('[DEBUG]', message);
  const debugDiv = document.getElementById('debug');
  if (debugDiv) {
    const time = new Date().toLocaleTimeString();
    debugDiv.innerHTML += `[${time}] ${message}<br>`;
    debugDiv.scrollTop = debugDiv.scrollHeight;
  }
}

// Show status message
function showStatus(message, type = 'loading') {
  const status = document.getElementById('status');
  if (!status) return;
  
  status.textContent = message;
  status.className = 'show ' + type;
  
  if (type !== 'loading') {
    setTimeout(() => {
      status.className = '';
    }, 5000);
  }
}

// Get text from page using message passing
async function getTextFromPage(type = 'full') {
  debug(`Getting ${type} text from page...`);
  
  try {
    // Get active tab
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    debug('Current tab: ' + tab.url);
    
    // Send message to content script
    return new Promise((resolve, reject) => {
      const action = type === 'full' ? 'getPageText' : 'getSelectedText';
      
      chrome.tabs.sendMessage(tab.id, {action: action}, (response) => {
        if (chrome.runtime.lastError) {
          debug('Error: ' + chrome.runtime.lastError.message);
          reject(new Error(chrome.runtime.lastError.message));
        } else if (response && response.text) {
          debug(`Received ${response.text.length} characters`);
          resolve(response.text);
        } else {
          reject(new Error('No text received'));
        }
      });
    });
  } catch (error) {
    debug('Error getting text: ' + error.message);
    throw error;
  }
}

// Send text to API
async function analyzeText(apiUrl, text, sourceUrl) {
  debug(`Sending ${text.length} chars to API...`);
  
  try {
    const endpoint = apiUrl + '/analyze-text/';
    debug('API endpoint: ' + endpoint);
    
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: text,
        source_url: sourceUrl || 'browser-extension'
      })
    });
    
    debug('Response status: ' + response.status);
    
    if (!response.ok) {
      const errorText = await response.text();
      debug('Error response: ' + errorText);
      
      // Try to parse error message
      try {
        const errorData = JSON.parse(errorText);
        throw new Error(errorData.error || errorData.message || `API error: ${response.status}`);
      } catch {
        throw new Error(`API error (${response.status}): ${errorText.substring(0, 100)}`);
      }
    }
    
    const data = await response.json();
    debug('Success! Got ' + (data.recommended_courses ? data.recommended_courses.length : 0) + ' courses');
    
    displayResults(data);
    showStatus('Analysis complete!', 'success');
    
  } catch (error) {
    showStatus('Error: ' + error.message, 'error');
    debug('Error: ' + error.message);
  }
}

// Display results
function displayResults(data) {
  debug('Displaying results...');
  
  const resultsDiv = document.getElementById('results');
  if (!resultsDiv) return;
  
  let html = '<h2>Analysis Results</h2>';
  
  // Summary
  if (data.summary) {
    html += '<div class="result-section">';
    html += '<h3>📊 Summary</h3>';
    html += `<p>Found ${data.summary.total_concepts || 0} concepts and ${data.summary.total_equations || 0} equations</p>`;
    html += '</div>';
  }
  
  // Top concepts
  if (data.top_concepts && data.top_concepts.length > 0) {
    html += '<div class="result-section">';
    html += '<h3>🧠 Top Concepts</h3>';
    data.top_concepts.forEach(concept => {
      const confidence = concept.confidence ? (concept.confidence * 100).toFixed(0) : '?';
      const keywords = concept.matched_keywords ? concept.matched_keywords.join(', ') : '';
      html += '<div class="concept-item">';
      html += `<strong>${concept.concept || 'Unknown'}</strong> (${confidence}% confidence)`;
      if (keywords) {
        html += `<br>Keywords: ${keywords}`;
      }
      html += '</div>';
    });
    html += '</div>';
  }
  
  // Recommended courses
  if (data.recommended_courses && data.recommended_courses.length > 0) {
    html += '<div class="result-section">';
    html += '<h3>🎓 Recommended Courses</h3>';
    data.recommended_courses.forEach(course => {
      html += '<div class="course-item">';
      html += `<strong>${course.course_number}: ${course.title}</strong><br>`;
      if (course.description) {
        html += `${course.description}<br>`;
      }
      if (course.url) {
        html += `<a href="${course.url}" target="_blank" class="course-link">View on MIT OCW →</a>`;
      }
      html += '</div>';
    });
    html += '</div>';
  } else {
    html += '<p>No courses found. Try selecting more text or a different page.</p>';
  }
  
  resultsDiv.innerHTML = html;
  resultsDiv.className = 'show';
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', async () => {
  debug('Extension popup opened');
  
  // Check if chrome.tabs API is available
  if (!chrome.tabs) {
    debug('ERROR: chrome.tabs API not available!');
    showStatus('Extension permissions error. Please reinstall.', 'error');
    return;
  }
  
  try {
    // Load saved API URL
    const result = await chrome.storage.local.get(['apiUrl']);
    const apiUrl = result.apiUrl || DEFAULT_API_URL;
    const apiInput = document.getElementById('apiUrl');
    if (apiInput) {
      apiInput.value = apiUrl;
      debug('Loaded API URL: ' + apiUrl);
    }
  } catch (error) {
    debug('Error loading settings: ' + error.message);
  }
  
  // Save settings button
  const saveBtn = document.getElementById('saveSettings');
  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      const apiUrl = document.getElementById('apiUrl').value;
      if (!apiUrl) {
        showStatus('Please enter an API URL', 'error');
        return;
      }
      
      try {
        await chrome.storage.local.set({apiUrl: apiUrl});
        showStatus('Settings saved!', 'success');
        debug('Settings saved: ' + apiUrl);
      } catch (error) {
        showStatus('Error: ' + error.message, 'error');
      }
    });
  }
  
  // Test API button
  const testBtn = document.getElementById('testApi');
  if (testBtn) {
    testBtn.addEventListener('click', async () => {
      const apiUrl = document.getElementById('apiUrl').value;
      if (!apiUrl) {
        showStatus('Please enter an API URL first', 'error');
        return;
      }
      
      showStatus('Testing API connection...', 'loading');
      debug('Testing API: ' + apiUrl);
      
      try {
        const response = await fetch(apiUrl + '/health/');
        
        if (response.ok) {
          const data = await response.json();
          showStatus('✅ API is working! Mode: ' + (data.mode || 'unknown'), 'success');
          debug('API test successful: ' + JSON.stringify(data));
        } else {
          showStatus('❌ API returned error: ' + response.status, 'error');
          debug('API error status: ' + response.status);
        }
      } catch (error) {
        showStatus('❌ Cannot connect to API: ' + error.message, 'error');
        debug('Connection error: ' + error.message);
      }
    });
  }
  
  // Analyze page button
  const analyzeBtn = document.getElementById('analyzePage');
  if (analyzeBtn) {
    analyzeBtn.addEventListener('click', async () => {
      debug('Analyze page button clicked');
      
      const apiUrl = document.getElementById('apiUrl').value;
      if (!apiUrl) {
        showStatus('Please enter API URL first', 'error');
        return;
      }
      
      showStatus('Extracting page text...', 'loading');
      
      try {
        const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
        const pageText = await getTextFromPage('full');
        
        if (!pageText || pageText.length < 100) {
          showStatus('Not enough text found on this page', 'error');
          debug('Text too short: ' + (pageText ? pageText.length : 0) + ' chars');
          return;
        }
        
        showStatus('Analyzing text...', 'loading');
        await analyzeText(apiUrl, pageText.substring(0, 50000), tab.url);
        
      } catch (error) {
        showStatus('Error: ' + error.message, 'error');
        debug('Error in analyze: ' + error.message);
        
        // Suggest reload if content script not loaded
        if (error.message.includes('Could not establish connection')) {
          showStatus('Please refresh the page and try again', 'error');
          debug('Content script not loaded. Page refresh needed.');
        }
      }
    });
  }
  
  // Analyze selection button
  const selectionBtn = document.getElementById('analyzeSelection');
  if (selectionBtn) {
    selectionBtn.addEventListener('click', async () => {
      debug('Analyze selection button clicked');
      
      const apiUrl = document.getElementById('apiUrl').value;
      if (!apiUrl) {
        showStatus('Please enter API URL first', 'error');
        return;
      }
      
      showStatus('Getting selected text...', 'loading');
      
      try {
        const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
        const selectedText = await getTextFromPage('selection');
        
        if (!selectedText || selectedText.length < 100) {
          showStatus('Please select at least 100 characters of text', 'error');
          debug('Selection too short: ' + (selectedText ? selectedText.length : 0) + ' chars');
          return;
        }
        
        showStatus('Analyzing selected text...', 'loading');
        await analyzeText(apiUrl, selectedText.substring(0, 50000), tab.url);
        
      } catch (error) {
        showStatus('Error: ' + error.message, 'error');
        debug('Error in analyze selection: ' + error.message);
      }
    });
  }
  
  debug('All event listeners attached successfully');
});

console.log('Popup.js loaded completely');