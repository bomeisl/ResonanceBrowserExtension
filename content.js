console.log('Physics Course Recommender content script loaded');

// Function to extract page text
function getPageText() {
    // Try to find main content
    const selectors = [
        'article',
        '.article',
        '#article',
        '.ltx_document',     // ArXiv
        '.mw-parser-output', // Wikipedia
        'main',
        '[role="main"]',
        '.content',
        '#content',
        '.post-content'
    ];

    for (const selector of selectors) {
        const element = document.querySelector(selector);
        if (element) {
            const text = element.innerText || element.textContent;
            if (text && text.length > 500) {
                return text;
            }
        }
    }

    // Fallback to body text
    return document.body.innerText || document.body.textContent || '';
}

// Function to get selected text
function getSelectedText() {
    return window.getSelection().toString();
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Received message:', request.action);

    if (request.action === 'getPageText') {
        const text = getPageText();
        sendResponse({text: text});
    } else if (request.action === 'getSelectedText') {
        const text = getSelectedText();
        sendResponse({text: text});
    }

    return true; // Keep message channel open for async response
});