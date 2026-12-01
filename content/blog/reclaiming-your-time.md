---
title: Reclaim your time
date: 2026-11-29
description: Eliminate distractions on your devices
folder: thoughts
draft: false
featured: true
---
By default, phones are distraction machines.
Social media algorithms are so effective at stealing our evenings and time for passion projects.
This tutorial will help you relaim your time and focus by eliminating notifications and blocking apps/websites. 
It takes 10 minutes and saves you countless hours. 
## Intro
I recently went home for Thanksgiving and found myself returning to old habits from high school, like scrolling reels late into the night and watching YouTube videos over lunch. I hadn't done these in months since I had installed an app blocking app. However, I deleted the app over some privacy concerns but hadn't found an alternative, so I had no app blocks enabled. I also had a Windows machine with no built-in app blocking. 

This post covers a step-by-step tutorial for the following:
1. **IPhone: Block specific apps**
2. **IPhone: Quieter notifications**
3. **Windows: Block websites**

Also, I recommend deleting all social media apps.
## 1. IPhone: Block specific apps
This guide shows you how to block specific apps and websites for IPhone. You can configure a specific amount of time to allow each app or do a strict block. Have a friend nearby to lock the app block settings for you so you don't easily ignore it whenever you're in a doomscrolling mood.

```slideshow
/public/blog/images/reclaiming-your-time/iphone1.jpg | Open the Settings app on your phone.
/public/blog/images/reclaiming-your-time/iphone2.jpg | In the bottom bar, search for "Screen Time" and tap on the first option.
/public/blog/images/reclaiming-your-time/iphone3.jpg | Here's how to set up blocking for specific apps and websites. Click on "App Limits"
/public/blog/images/reclaiming-your-time/iphone4.jpg | You'll see this menu appear. You can search for apps specifically or just block websites. 
/public/blog/images/reclaiming-your-time/iphone5.jpg | On my phone, I've deleted all distracting apps, but sometimes visit these apps on Safari. To block websites, scroll to the bottom and click "Add Website" and add them there. 
/public/blog/images/reclaiming-your-time/iphone6.jpg | After adding a site or app, you'll see this popup. You can customize how much time you want per day to use these. I set this to 0 hours. Make sure to enable "Block at End of Limit"
/public/blog/images/reclaiming-your-time/iphone7.jpg | Now, in the App Limits page, you should see your block like this.
/public/blog/images/reclaiming-your-time/iphone8.jpg | Since Screen Time makes it really easy to bypass blocks, I recommend giving your friend your phone and having them create a screen time lock here under "Lock Screen Time Settings". This way, you can't bypass the block.
/public/blog/images/reclaiming-your-time/iphone9.jpg | Now, go to a blocked site or app. You should see that it's blocked. You should see the option. 
/public/blog/images/reclaiming-your-time/iphone10.jpg | When you click "Ask for More Time", you should see these options. This means that you can't easily bypass the block or disable for the day, for example.
```
## 2. IPhone: Quieter notifications
**Goals**
1. **No notifications on lock screen**: No notifications upon opening my phone. The lock screen only shows the date and time. Once I swipe up, I will see all notifications.
I initially found this difficult, since I missed some texts, but once I got used to it, it was nice to not constantly get distracted by a group chat or random apps.
2. **No unnecessary notifications**: No annoying Messenger messages or other spam.
3. **No popups while using phone**: When I am using my phone, I do not want any popups at the top of the screen distracting me (e.g. a text message). When I check for notifications, it's an intentional swipe-down to see the Notification Center. 
4. **No sounds or vibrations**: My phone should only ever make sounds or vibrate if I'm getting a call or my morning alarm is ringing.
5. **No phone calls from non-contacts**: No spam calls. I turn this off if I'm expecting a call from an unknown numbers. You could also do **scheduled call blocking for non-contacts**

**Tutorial**
1. Always keep your ringer on. For the latest IPhones, that's the top button on the left side of the device. For older devices, it's a switch.
2. Go to the "Settings" app
3. Search on the bottom bar for "Notifications". Click on the first option (red bell icon).
4. **No notifications on lock screen**: For the first option "Display As", click "Count" instead of "Stack". Now on the lock screen, you won't see notifications until you intentionally swipe up. 
5. Scroll down to "Notification Style" (which lists all the apps)
6. **No unnecessary notifications**: Go through the list of apps and identify any apps that give you unnecessary notifications. Tap on it and toggle off "Allow Notifications"
7. **No popups while using phone**: For all apps, under the "Alerts" section, toggle off "Banners". This will prevent distracting banners from appearing while you're using your phone. 
8. **No sounds or vibrations**: for all apps except Phone and FaceTime, toggle off "Sounds". 
    1. **No text sounds or vibrations**: In the Settings app bottom bar, search for "Sounds". Tap the option "Sounds & Haptics"
    2. For the top option "Haptics", set it to "None"
    3. Return to previous page and set the option "Text Tone" to "None".
9. **No phone calls from non-contacts**: in the "Settings" app bottom bar, search for "Phone" and tap on the option "Phone". Scroll down to section "Screen Unknown Callers" and set this to "Silence". When you're expecting a call from an unknown caller, you can set this to "Never". 
    - **scheduled call blocking for non-contacts**
    1.  In the "Settings" app bottom bar, search for "Do Not Disturb". 
    2. Tap on the text "People".
    3. Make sure the first option is "Allow Notifications From"
    3. Select people that should override this scheduled block by adding them with the "Add People" button.
    4. Return to the first "Do Not Disturb" menu
    5. Scroll down to "Set a Schedule" and click "Add schedule" 
    6. Choose "Time" 
    7. Choose a time range when you want unknown numbers blocked
Done! Now, your phone is more distraction-free!

## 3. Windows: Block websites
1. In the Windows searchbar, search for "Powershell"
2. Open it and run this command:
    - *Start-Process notepad.exe -Verb RunAs -ArgumentList "$env:SystemRoot\System32\drivers\etc\hosts"*
3. Click "Yes" to the popup
4. Go to the bottom and type out the addresses of the sites you want to block with 0.0.0.0 in the front like this:
    - *0.0.0.0 reddit.com*
    - *0.0.0.0 www.reddit.com*
    - *0.0.0.0 youtube.com*
    - *0.0.0.0 www.youtube.com*
    - *0.0.0.0 m.youtube.com*
5. Save and then run this command in Powershell
    - *ipconfig /flushdns*
6. Done! Now those sites are blocked! Don't unblock them!

## Where to go from here
Great. You've made your phone dumber and quieter.
What do you do with all this extra time? 

If we unlock an extra (exhausted) hour a day, what should we do with it? Read? Journal? Go on a walk? Play piano?
Are these things really better than scrolling?  (yes?)
What if I'm feeling like crap for some reason and simply want to scroll? Is there something wrong with that? I wish I had some more human (?) alternative. 

The only way to keep these app blocks is to find a way to use this "discovered" time in a way that feels good and easy, but isn't so addictive.
I've been struggling with this. I think we all do. Even before phones, people watched TV after work for hours. Yes, that was different. People watched the same thing together, talked during commercials, whatever. It feels better than the solo, mindless doomscroll, but it's still distraction.

What do I do with all this extra time after work when I'm feeling tired, crappy, impulsive?

Am I trying to avoid thoughts by constantly distracting myself?

Who am I when I'm not scrolling at 8 PM with no plans nor energy?

Who am I when I do nothing?

-alex