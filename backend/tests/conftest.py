import os
import sys
import pytest
from pathlib import Path

# Ensure backend modules can be imported
backend_dir = Path(__file__).parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

@pytest.fixture(scope="session", autouse=True)
def setup_fixture_run(tmp_path_factory):
    """
    Create a fixture run in a temporary directory, run the data and artifact generation pipeline,
    then monkeypatch config so tests automatically use this directory.
    """
    temp_runs_dir = tmp_path_factory.mktemp("runs")
    fixture_dir = temp_runs_dir / "fixture"
    
    # 1. Generate raw data
    from scripts import make_fixture_run
    make_fixture_run.main(output_dir=str(fixture_dir))
    
    # 2. Build artifacts
    import build_artifacts
    old_argv = sys.argv
    sys.argv = ["build_artifacts.py", "--dir", str(fixture_dir)]
    build_artifacts.main()
    sys.argv = old_argv

    # 3. Force system to use temporary directory
    import config
    import store
    os.environ["ACTIVE_RUN"] = "fixture"
    config.RUNS_DIR = temp_runs_dir
    config.ACTIVE_RUN = "fixture"
    store.RUNS_DIR = temp_runs_dir
    store.ACTIVE_RUN = "fixture"
    
    # Reset store cache if main was imported beforehand
    from main import state
    state.store = None
    state.classifier = None
    
    yield