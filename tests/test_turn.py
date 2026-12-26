"""Exercise real SDK tool wrappers without a running model or external network."""
import unittest
from types import SimpleNamespace
from unittest.mock import patch, Mock
from agents.tool_context import ToolContext
from app import agent, tools, turn
from app.state import AppState


class AssistantTurn(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.state = AppState("turn")

    def test_permissions(self):
        def allowed(message):
            return turn.permissions(message, self.state, tools.can_import(message))
        self.assertEqual(allowed("Find senior ML jobs"), turn.READ_ONLY)
        self.assertNotIn("read_vacancy", allowed("Import GitHub https://github.com/example"))
        self.assertIn("import_github_projects", allowed("Refresh my GitHub projects"))
        self.assertNotIn("import_github_projects", allowed("How do I import GitHub projects?"))
        self.assertIn("read_vacancy", allowed("https://example.org/jobs/24"))
        self.state.vacancy = {"title": "Engineer"}
        self.assertIn("cover_letter_saver", allowed("Write a cover letter"))
        self.assertNotIn("cover_letter_saver", allowed("Don't write a cover letter"))
        self.assertNotIn("cover_letter_saver", allowed("Explain what a cover letter is"))

    def test_failed_load_cannot_use_previous_role(self):
        guard = turn.Turn({"read_vacancy", "cover_letter_saver"}, set())
        token = turn.current.set(guard)
        try:
            guard.record("read_vacancy", "ERROR: Could not load posting.")
            self.assertIn("ERROR", guard.start("cover_letter_saver"))
            self.assertEqual(guard.finish("Saved!"), "Could not load posting.")
        finally:
            turn.current.reset(token)

    async def chat(self, prompt, invoke):
        with patch.object(agent, "_agent", Mock()), patch.object(agent, "chat_memory"), \
                patch("app.copilot.context", return_value=""), patch.object(agent.Runner, "run", side_effect=invoke):
            result = await agent.run_chat(self.state, prompt)
        self.assertIsNone(turn.current.get())
        return result

    async def test_failed_import_cannot_be_reported_as_success(self):
        async def invoke(*args, **kw):
            ctx = ToolContext(context=self.state, tool_call_id="1", tool_name="import_github_projects", tool_arguments="{}")
            await tools.import_github_projects.on_invoke_tool(ctx, '{"username":"invented"}')
            return SimpleNamespace(final_output="Imported projects!")
        with patch.object(tools.actions, "github_summary") as load:
            result = await self.chat("Import my GitHub projects", invoke)
            load.assert_not_called()
        self.assertIn("GitHub username", result)

    async def test_duplicate_writes_and_generated_links(self):
        async def invoke(*args, **kw):
            ctx = ToolContext(context=self.state, tool_call_id="1", tool_name="read_vacancy", tool_arguments="{}")
            for _ in range(2):
                await tools.read_vacancy.on_invoke_tool(ctx, '{"source":"https://example.org/jobs/12"}')
            return SimpleNamespace(final_output="https://example.org/jobs/12 https://docs.example.org/path [fake](https://fake.org/job)")
        with patch.object(tools.actions, "load_vacancy", return_value="See https://docs.example.org/path") as load:
            result = await self.chat("Review https://example.org/jobs/12", invoke)
            load.assert_called_once()
        self.assertIn("example.org/jobs/12", result)
        self.assertIn("docs.example.org/path", result)
        self.assertNotIn("fake.org", result)
