import os
import pytest
from unittest.mock import patch, AsyncMock

import config
import chat_tools
from store import RunStore

@pytest.fixture
def store():
    os.environ["ACTIVE_RUN"] = "fixture"
    return RunStore("fixture")

@pytest.fixture(autouse=True)
def reset_rate_limits():
    chat_tools._rate_limits.clear()
    yield

@pytest.mark.asyncio
async def test_chat_message_too_long(store):
    ans, tc, refused = await chat_tools.process_chat(store, "A" * (config.CHAT_MAX_MESSAGE_CHARS + 1))
    assert refused is True
    assert "length" in ans.lower() or "độ dài" in ans.lower()

@pytest.mark.asyncio
async def test_chat_rate_limit(store):
    config.CHAT_RATE_LIMIT_PER_MIN = 2
    await chat_tools.process_chat(store, "msg 1", client_ip="10.0.0.1")
    await chat_tools.process_chat(store, "msg 2", client_ip="10.0.0.1")
    ans, tc, refused = await chat_tools.process_chat(store, "msg 3", client_ip="10.0.0.1")
    assert refused is True
    assert "fast" in ans.lower() or "nhanh" in ans.lower()

@pytest.mark.asyncio
async def test_chat_no_key_fallback(store):
    config.GEMINI_API_KEY = ""
    ans, tc, refused = await chat_tools.process_chat(store, "Why is R2 negative in 2026?")
    assert "SSE" in ans  # Rơi về deterministic route[cite: 1]

@pytest.mark.asyncio
@patch("llm_agent.answer_with_gemini", new_callable=AsyncMock)
async def test_chat_llm_hallucination_fallback(mock_llm, store):
    config.GEMINI_API_KEY = "dummy_key"
    # Giả lập LLM bịa ra con số 999.99 không tồn tại trong kết quả công cụ
    mock_llm.return_value = (
        "Độ chính xác là 999.99", 
        [{"tool": "compare_models", "args": {}, "source_file": "mock.csv", "row_count": 1, "data": [{"accuracy_2023": "0.85"}]}], 
        False
    )
    
    ans, tc, refused = await chat_tools.process_chat(store, "Mô hình có độ chính xác bao nhiêu?")
    
    # Số 999.99 không hợp lệ -> huỷ phản hồi của LLM và rơi về router luật
    assert "999.99" not in ans
    assert "I am an AI Research Assistant" in ans

@pytest.mark.asyncio
@patch("llm_agent.answer_with_gemini", new_callable=AsyncMock)
async def test_chat_llm_valid_response(mock_llm, store):
    config.GEMINI_API_KEY = "dummy_key"
    # Giả lập LLM phản hồi hợp lệ khớp số liệu
    mock_llm.return_value = (
        "Mô hình đạt độ chính xác 0.85 trên 2024 mẫu.",
        [{
            "tool": "compare_models",
            "args": {},
            "source_file": "round1_5_classifier_models.csv",
            "row_count": 1,
            "data": {"accuracy": 0.85}
        }],
        False
    )
    
    ans, tc, refused = await chat_tools.process_chat(store, "Độ chính xác bao nhiêu?")
    assert "0.85" in ans
    assert len(tc) == 1
    assert tc[0]["tool"] == "compare_models"
    assert "data" not in tc[0]  # Đã lược bỏ data nội bộ trước khi trả ra ngoài
    assert refused is False