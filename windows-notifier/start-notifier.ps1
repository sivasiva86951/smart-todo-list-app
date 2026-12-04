param(
  [string]$UserId = "sivasiva86951@gmail.com",
  [string]$ApiBase = "https://remindly-todo-app.vercel.app",
  [int]$PollSeconds = 60
)

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Load WinRT Toast Notification APIs for Windows 10/11 Notification Center
$null = [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
$null = [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]

# Use PowerShell's registered AppUserModelId so Windows 11 displays & persists toasts in Notification Center
$AppId = "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe"

function Escape-Xml([string]$text) {
  if (-not $text) { return "" }
  return [System.Security.SecurityElement]::Escape($text)
}

function Show-WindowsNotification([string]$title, [string]$body) {
  try {
    $safeTitle = Escape-Xml $title
    $safeBody = Escape-Xml $body
    $template = @"
<toast>
  <visual>
    <binding template="ToastGeneric">
      <text>$safeTitle</text>
      <text>$safeBody</text>
    </binding>
  </visual>
  <audio src="ms-winsoundevent:Notification.Reminder" />
</toast>
"@
    $xml = New-Object Windows.Data.Xml.Dom.XmlDocument
    $xml.LoadXml($template)
    $toast = [Windows.UI.Notifications.ToastNotification]::new($xml)
    $notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($AppId)
    $notifier.Show($toast)
  } catch {
    # Fallback to legacy tray balloon if WinRT is unavailable
    $notifyIcon = New-Object System.Windows.Forms.NotifyIcon
    $notifyIcon.Icon = [System.Drawing.SystemIcons]::Information
    $notifyIcon.Visible = $true
    $notifyIcon.ShowBalloonTip(8000, $title, $body, [System.Windows.Forms.ToolTipIcon]::Info)
  }
}

$sentKeys = @{}

Show-WindowsNotification "SmartTodo Notifier Active" "Watching tasks for '$UserId'. Alerts will appear here in Windows Notification Center."
Write-Host "SmartTodo Windows 11 Notification Center Notifier running for userId='$UserId'..."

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

        $c = $todo.customReminder
        if ($todo.dueTime -and $c) {
          $dueDt = [datetime]::ParseExact("$effDate $($todo.dueTime)", "yyyy-MM-dd HH:mm", $null)
          if ($c.oneHourBefore) {
            $t1 = $dueDt.AddHours(-1)
            $k1 = "$($todo.id)_1h_$effDate"
            if ($now -ge $t1 -and ($now - $t1).TotalMinutes -le 15 -and -not $sentKeys.ContainsKey($k1)) {
              Show-WindowsNotification "1 Hour Before: $($todo.title)" "Due at $($todo.dueTime) ($($todo.category))"
              $sentKeys[$k1] = $true
            }
          }
          if ($c.halfHourBefore) {
            $t2 = $dueDt.AddMinutes(-30)
            $k2 = "$($todo.id)_30m_$effDate"
            if ($now -ge $t2 -and ($now - $t2).TotalMinutes -le 15 -and -not $sentKeys.ContainsKey($k2)) {
              Show-WindowsNotification "30 Min Before: $($todo.title)" "Due at $($todo.dueTime) ($($todo.category))"
              $sentKeys[$k2] = $true
            }
          }
          if ($c.tenMinBefore) {
            $t10 = $dueDt.AddMinutes(-10)
            $k10 = "$($todo.id)_10m_$effDate"
            if ($now -ge $t10 -and ($now - $t10).TotalMinutes -le 15 -and -not $sentKeys.ContainsKey($k10)) {
              Show-WindowsNotification "10 Min Before: $($todo.title)" "Starts at $($todo.dueTime) ($($todo.category))"
              $sentKeys[$k10] = $true
            }
          }
          if ($c.fiveMinBefore) {
            $t5 = $dueDt.AddMinutes(-5)
            $k5 = "$($todo.id)_5m_$effDate"
            if ($now -ge $t5 -and ($now - $t5).TotalMinutes -le 15 -and -not $sentKeys.ContainsKey($k5)) {
              Show-WindowsNotification "5 Min Before: $($todo.title)" "Starting soon at $($todo.dueTime) ($($todo.category))"
              $sentKeys[$k5] = $true
            }
          }
          if ($c.customMinutesBefore -and [int]$c.customMinutesBefore -gt 0) {
            $mins = [int]$c.customMinutesBefore
            $tc = $dueDt.AddMinutes(-$mins)
            $kc = "$($todo.id)_cm${mins}_$effDate"
            if ($now -ge $tc -and ($now - $tc).TotalMinutes -le 15 -and -not $sentKeys.ContainsKey($kc)) {
              Show-WindowsNotification "$mins Min Before: $($todo.title)" "Starts at $($todo.dueTime) ($($todo.category))"
              $sentKeys[$kc] = $true
            }
          }
        }

        if ($c -and $c.sameDayEnabled -and $c.sameDayTime) {
          $ts = [datetime]::ParseExact("$effDate $($c.sameDayTime)", "yyyy-MM-dd HH:mm", $null)
          $ks = "$($todo.id)_same_$effDate"
          if ($now -ge $ts -and ($now - $ts).TotalMinutes -le 15 -and -not $sentKeys.ContainsKey($ks)) {
            Show-WindowsNotification "Task Reminder: $($todo.title)" "Scheduled for today ($($todo.category))"
            $sentKeys[$ks] = $true
          }
        }
      }
    }
  } catch {
    # Ignore transient network errors
  }
  Start-Sleep -Seconds $PollSeconds
}
