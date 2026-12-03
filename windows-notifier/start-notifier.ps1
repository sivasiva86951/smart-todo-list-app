param(
  [string]$UserId = "siva",
  [string]$ApiBase = "https://remindly-todo-app.vercel.app",
  [int]$PollSeconds = 60
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Icon = [System.Drawing.SystemIcons]::Information
$notifyIcon.BalloonTipTitle = "SmartTodo"
$notifyIcon.Visible = $true

$sentKeys = @{}

function Show-WindowsBalloon($title, $body) {
  $notifyIcon.BalloonTipTitle = $title
  $notifyIcon.BalloonTipText = $body
  $notifyIcon.ShowBalloonTip(8000)
}

Show-WindowsBalloon "SmartTodo Notifier Active" "Watching tasks for '$UserId' every $PollSeconds seconds."
Write-Host "SmartTodo Windows Notifier running for userId='$UserId'..."

while ($true) {
  try {
    $resp = Invoke-RestMethod -Uri "$ApiBase/api/tasks?userId=$UserId" -Method Get -TimeoutSec 15
    if ($resp.ok -and $resp.todos) {
      $now = Get-Date
      $todayStr = $now.ToString("yyyy-MM-dd")

      foreach ($todo in $resp.todos) {
        if ($todo.completed) { continue }
        $effDate = if ($todo.dailyRepeat) { $todayStr } else { $todo.dueDate }
        if (-not $effDate) { continue }

        if ($todo.dueTime -and $todo.customReminder) {
          $dueDt = [datetime]::ParseExact("$effDate $($todo.dueTime)", "yyyy-MM-dd HH:mm", $null)
          if ($todo.customReminder.oneHourBefore) {
            $t1 = $dueDt.AddHours(-1)
            $k1 = "$($todo.id)_1h_$effDate"
            if ($now -ge $t1 -and ($now - $t1).TotalMinutes -le 15 -and -not $sentKeys.ContainsKey($k1)) {
              Show-WindowsBalloon "1 Hour Before: $($todo.title)" "Due at $($todo.dueTime) ($($todo.category))"
              $sentKeys[$k1] = $true
            }
          }
          if ($todo.customReminder.halfHourBefore) {
            $t2 = $dueDt.AddMinutes(-30)
            $k2 = "$($todo.id)_30m_$effDate"
            if ($now -ge $t2 -and ($now - $t2).TotalMinutes -le 15 -and -not $sentKeys.ContainsKey($k2)) {
              Show-WindowsBalloon "30 Min Before: $($todo.title)" "Due at $($todo.dueTime) ($($todo.category))"
              $sentKeys[$k2] = $true
            }
          }
        }
      }
    }
  } catch {
    # Ignore transient network errors
  }
  Start-Sleep -Seconds $PollSeconds
}
