/* chatSD v0.3 — stream-renderer.js */
(function () {
  "use strict";

  var C = window.ChatSD;
  var esc = C.utils.esc;
  var renderMarkdown = C.utils.renderMarkdown;
  var scrollToBottom = C.utils.scrollToBottom;

  // Active streams: messageId -> { el, tokens, raw }
  var activeStreams = {};

  /**
   * startStream(msgEl, messageId) — create empty bubble for streaming
   * msgEl: the .message element already in DOM
   */
  function startStream(msgEl, messageId) {
    var bubble = msgEl.querySelector(".msg-bubble");
    if (!bubble) return;
    bubble.innerHTML = '<span class="stream-cursor">▍</span>';
    activeStreams[messageId] = {
      el: bubble,
      msgEl: msgEl,
      raw: "",
      tokens: []
    };
  }

  /**
   * appendToken(messageId, token) — append token, render incrementally
   * Hides SD_COMMAND blocks, tool calls, and <think> tags during streaming
   */
  function appendToken(messageId, token) {
    var stream = activeStreams[messageId];
    if (!stream) return;

    stream.raw += token;
    stream.tokens.push(token);

    // Strip content that shouldn't be shown to user during streaming:
    var displayText = stream.raw;

    // 1. <think>...</think> completed blocks
    displayText = displayText.replace(/<think>[\s\S]*?<\/think>/g, "");
    // 2. <think>... unclosed (still thinking)
    displayText = displayText.replace(/<think>[\s\S]*$/g, "");

    // 3. SD_COMMAND blocks
    displayText = displayText.replace(/```SD_COMMAND[\s\S]*?```/g, "");
    displayText = displayText.replace(/```SD_COMMAND[\s\S]*$/g, "");

    // 4. <!--TOOL_CALL ... TOOL_CALL--> completed
    displayText = displayText.replace(/<!--TOOL_CALL[\s\S]*?TOOL_CALL-->/g, "");
    // 5. <!--TOOL_CALL ... unclosed
    displayText = displayText.replace(/<!--TOOL_CALL[\s\S]*$/g, "");

    // 6. ```json code blocks containing "tool" key (tool call format)
    displayText = displayText.replace(/```json\s*\n\s*\{[\s\S]*?"tool"[\s\S]*?```/g, "");
    // 7. Unclosed ```json with "tool" (still outputting)
    displayText = displayText.replace(/```json\s*\n\s*\{[\s\S]*?"tool"[\s\S]*$/g, "");

    // 8. [TOOL: ...)] inline format
    displayText = displayText.replace(/\[TOOL:\s*\w+\([\s\S]*?\)\]/g, "");
    displayText = displayText.replace(/\[TOOL:\s*\w+\([\s\S]*$/g, "");

    displayText = displayText.trim();

    // Render with simple markdown + cursor
    stream.el.innerHTML = renderMarkdown(displayText) + '<span class="stream-cursor">▍</span>';
    scrollToBottom();
  }

  /**
   * endStream(messageId) — finalize stream, render full markdown, extract SD commands
   * Returns { text, sdCommands[] }
   */
  function endStream(messageId) {
    var stream = activeStreams[messageId];
    if (!stream) return { text: "", sdCommands: [] };

    var raw = stream.raw;

    // Extract SD_COMMAND blocks
    var sdCommands = [];
    var cmdRegex = /```SD_COMMAND\s*([\s\S]*?)```/g;
    var match;
    while ((match = cmdRegex.exec(raw)) !== null) {
      try {
        sdCommands.push(JSON.parse(match[1].trim()));
      } catch (e) {
        console.warn("[chatSD] Bad SD_COMMAND JSON:", e);
      }
    }

    // Clean text (remove SD_COMMAND blocks, tool calls, think tags)
    var cleanText = raw;
    // <think>...</think>
    cleanText = cleanText.replace(/<think>[\s\S]*?<\/think>/g, "");
    cleanText = cleanText.replace(/<think>[\s\S]*$/g, "");
    // SD_COMMAND
    cleanText = cleanText.replace(/```SD_COMMAND[\s\S]*?```/g, "");
    // <!--TOOL_CALL ... TOOL_CALL-->
    cleanText = cleanText.replace(/<!--TOOL_CALL[\s\S]*?TOOL_CALL-->/g, "");
    // ```json with "tool" key
    cleanText = cleanText.replace(/```json\s*\n\s*\{[\s\S]*?"tool"[\s\S]*?```/g, "");
    // [TOOL: ...]
    cleanText = cleanText.replace(/\[TOOL:\s*\w+\([\s\S]*?\)\]/g, "");
    cleanText = cleanText.trim();

    // Final render
    stream.el.innerHTML = renderMarkdown(cleanText);

    delete activeStreams[messageId];

    return { text: cleanText, sdCommands: sdCommands };
  }

  /**
   * isStreaming(messageId) — check if a stream is active
   */
  function isStreaming(messageId) {
    return !!activeStreams[messageId];
  }

  /**
   * getStreamEl(messageId) — get the message element for a stream
   */
  function getStreamEl(messageId) {
    var stream = activeStreams[messageId];
    return stream ? stream.msgEl : null;
  }

  C.streamRenderer = {
    startStream: startStream,
    appendToken: appendToken,
    endStream: endStream,
    isStreaming: isStreaming,
    getStreamEl: getStreamEl
  };
})();
