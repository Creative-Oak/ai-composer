cask "ai-composer" do
  version "0.1.0"
  sha256 "REPLACE_WITH_RELEASE_SHA256"

  url "https://github.com/your-org/ai-composer/releases/download/v#{version}/AI-Composer-#{version}-mac.zip"
  name "AI Composer"
  desc "macOS AI agent orchestrator with tmux backend"
  homepage "https://github.com/your-org/ai-composer"

  app "AI Composer.app"

  zap trash: [
    "~/Library/Application Support/ai-composer",
    "~/Library/Preferences/dev.ai-composer.plist"
  ]
end
