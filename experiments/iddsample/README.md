# IddSample: сборка и изолированная проверка

Исходник: [Microsoft Windows-driver-samples, `video/IndirectDisplay`](https://github.com/microsoft/Windows-driver-samples/tree/d49bb7d72f3651952b2b6e4ad28d14fe2247eb69/video/IndirectDisplay), commit `d49bb7d72f3651952b2b6e4ad28d14fe2247eb69`. Проверено на Windows 10 22H2, Visual Studio 2022 17.14.37906.3, SDK 10.1.26100.6901 и WDK 10.1.26100.6584.

Оригинал останавливается на предупреждении статического анализа C28183, которое проект считает ошибкой: результат `AvSetMmThreadCharacteristicsW()` может быть `NULL`, но передаётся в `AvRevertMmThreadCharacteristics()`. Патч [0001-check-avtask.patch](0001-check-avtask.patch) добавляет проверку перед вызовом. Исходники Microsoft вне этой строки не менялись.

```powershell
git clone https://github.com/microsoft/Windows-driver-samples.git
cd Windows-driver-samples
git checkout d49bb7d72f3651952b2b6e4ad28d14fe2247eb69
git apply ..\extendly\experiments\iddsample\0001-check-avtask.patch
& 'D:\DevTools\VisualStudio2022\MSBuild\Current\Bin\amd64\MSBuild.exe' 'video\IndirectDisplay\IddSampleDriver.sln' /m:1 /nr:false /t:Build /p:Configuration=Debug /p:Platform=x64 /p:WindowsTargetPlatformVersion=10.0.26100.0 /p:SignMode=Off /p:Inf2CatUseLocalTime=true /v:minimal
```

Пути в команде соответствуют проверенной машине; на другой машине укажите расположение своего 64-битного MSBuild. `/p:SignMode=Off` предотвращает создание/импорт тестового сертификата, поэтому результат **не пригоден для установки**. `/p:Inf2CatUseLocalTime=true` согласует проверку даты INF с локальной датой, которую пишет StampInf в часовом поясе UTC+3. Обычный 32-битный MSBuild здесь не загрузил `x86\InfVerif.dll`; 64-битный MSBuild прошёл эту проверку.

Результат после патча: exit code 0, INF signability test без ошибок и предупреждений, созданы `IddSampleDriver.dll`, `IddSampleDriver.inf`, `iddsampledriver.cat`, `IddSampleApp.exe`. Драйвер не устанавливался, монитор не появлялся. Сборка проверяет доступность toolchain и исходника, но не путь кадров IddCx, Windows 11 и работу реального дисплея.

Для гостевой VM Debug-версия `IddSampleApp.exe` не подошла: Windows сообщила об отсутствующей `ucrtbased.dll`. Однострочный [патч проекта приложения](0002-static-crt-app.patch) включает статическую CRT только для `Release|x64`. Он не меняет подписанный драйверный пакет.

```powershell
git apply ..\extendly\experiments\iddsample\0002-static-crt-app.patch
& 'D:\DevTools\VisualStudio2022\MSBuild\Current\Bin\amd64\MSBuild.exe' 'video\IndirectDisplay\IddSampleApp\IddSampleApp.vcxproj' /m:1 /nr:false /t:Rebuild /p:Configuration=Release /p:Platform=x64 /p:WindowsTargetPlatformVersion=10.0.26100.0 /v:minimal
```

`dumpbin /dependents` для полученного `IddSampleApp\x64\Release\IddSampleApp.exe` показал только `KERNEL32.dll` и `CFGMGR32.dll`, без Debug/VC++ CRT. SHA-256: `125EA502AD8CE70631404761289BB85786F7F19A312989A494E1D4F463D3043D`. Приложение ещё не испытано внутри VM; это только устранение обнаруженной зависимости.
