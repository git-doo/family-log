plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 빌드 번호: GitHub Actions에서 run 번호를 받아 버전 코드로 써요 (앱 업데이트가 덮어써지게)
val buildNo = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "com.familylog.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.familylog.app"
        minSdk = 26
        targetSdk = 35
        versionCode = buildNo
        versionName = "1.0.$buildNo"
        buildConfigField("String", "DEFAULT_URL", "\"\"")
        buildConfigField("String", "DL_BASE", "\"https://family-log-dl.sw84-doo.workers.dev/\"")
    }

    // 서명 키는 저장소에 없어요: GitHub Actions가 비밀값(KEYSTORE_B64, KEYSTORE_PASS)으로 release.jks를 만들어 줘요
    val ksFile = file("release.jks")
    val ksPass = System.getenv("KEYSTORE_PASS") ?: ""
    // lite: 삼성 '악성 앱 의심' 차단에 걸리는 권한(문자 받기·접근성 서비스)을 뺀 기본판 / full: 모두 들어 있는 판
    flavorDimensions += "kind"
    productFlavors {
        create("lite") { dimension = "kind"; buildConfigField("boolean", "HAS_SMS", "false") }
        create("full") { dimension = "kind"; buildConfigField("boolean", "HAS_SMS", "true") }
    }

    signingConfigs {
        create("release") {
            if (ksFile.exists() && ksPass.isNotEmpty()) {
                storeFile = ksFile
                storePassword = ksPass
                keyAlias = "familylog"
                keyPassword = ksPass
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (ksFile.exists() && ksPass.isNotEmpty()) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }
    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
    testOptions {
        unitTests.isIncludeAndroidResources = true
    }
    buildFeatures {
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("androidx.health.connect:connect-client:1.1.0-alpha07")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("androidx.test:core:1.6.1")
}
