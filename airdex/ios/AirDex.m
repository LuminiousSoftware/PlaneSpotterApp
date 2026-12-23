#import <Vision/Vision.h>
#include <string.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

static NSURL *entry(void) {
    return [NSBundle.mainBundle URLForResource:@"index" withExtension:@"html" subdirectory:@"www"];
}

static BOOL local(NSURL *url) {
    return url.isFileURL && [url.path isEqualToString:entry().path];
}

@interface TailReader : NSObject <WKScriptMessageHandlerWithReply>
@property(nonatomic) BOOL reading;
@end
@implementation TailReader
- (void)userContentController:(WKUserContentController *)controller
      didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id, NSString *))reply {
    if (!message.frameInfo.mainFrame || !local(message.webView.URL) || self.reading ||
        ![message.body isKindOfClass:NSString.class] || [message.body length] > 12000000) {
        reply(nil, @"Scan unavailable"); return;
    }
    self.reading = YES;
    NSString *encoded = message.body;
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
      @autoreleasepool {
        NSData *bytes = [[NSData alloc] initWithBase64EncodedString:encoded options:0];
        NSMutableArray *lines = [NSMutableArray array];
        VNRecognizeTextRequest *request = [VNRecognizeTextRequest new];
        request.recognitionLevel = VNRequestTextRecognitionLevelAccurate;
        request.usesLanguageCorrection = NO;
        request.minimumTextHeight = 0.008;
        request.recognitionLanguages = @[@"en-US"];
        VNImageRequestHandler *handler = bytes.length ? [[VNImageRequestHandler alloc] initWithData:bytes options:@{}] : nil;
        BOOL ok = [handler performRequests:@[request] error:nil];
        for (VNRecognizedTextObservation *obs in request.results) {
            VNRecognizedText *line = [obs topCandidates:1].firstObject;
            if (line && line.confidence >= 0.65 && line.string.length < 100)
                [lines addObject:line.string];
        }
        dispatch_async(dispatch_get_main_queue(), ^{
            self.reading = NO;
            reply(ok ? lines : nil, ok ? nil : @"Unable to read text");
        });
      }
    });
}
@end

@interface ShareHandler : NSObject <WKScriptMessageHandlerWithReply>
@property(nonatomic,weak) UIViewController *presenter;
@end
@implementation ShareHandler
- (void)userContentController:(WKUserContentController *)controller
      didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id, NSString *))reply {
    if (!message.frameInfo.mainFrame || !local(message.webView.URL) ||
        ![message.body isKindOfClass:NSDictionary.class] || !self.presenter || self.presenter.presentedViewController) {
        reply(nil, @"Sharing unavailable"); return;
    }
    NSString *base64 = message.body[@"base64"];
    NSString *kind = message.body[@"kind"];
    if (![base64 isKindOfClass:NSString.class] || base64.length > 23000000 ||
        ![@[@"pdf", @"png"] containsObject:kind]) { reply(nil, @"Invalid card file"); return; }
    NSData *data = [[NSData alloc] initWithBase64EncodedString:base64 options:0];
    const char *magic = [kind isEqualToString:@"pdf"] ? "%PDF" : "\x89PNG";
    if (data.length < 8 || memcmp(data.bytes, magic, 4)) { reply(nil, @"Invalid card data"); return; }
    NSURL *dir = [[NSURL fileURLWithPath:NSTemporaryDirectory()] URLByAppendingPathComponent:NSUUID.UUID.UUIDString];
    NSURL *url = [dir URLByAppendingPathComponent:[@"AirDex." stringByAppendingString:kind]];
    NSFileManager *files = NSFileManager.defaultManager;
    if (![files createDirectoryAtURL:dir withIntermediateDirectories:YES attributes:nil error:NULL] ||
        ![data writeToURL:url options:NSDataWritingAtomic | NSDataWritingFileProtectionComplete error:NULL]) {
        reply(nil, @"Could not save export"); return;
    }
    UIActivityViewController *vc = [[UIActivityViewController alloc] initWithActivityItems:@[url] applicationActivities:nil];
    vc.popoverPresentationController.sourceView = self.presenter.view;
    vc.popoverPresentationController.sourceRect = self.presenter.view.bounds;
    vc.completionWithItemsHandler = ^(UIActivityType activity, BOOL done, NSArray *items, NSError *error) {
        [files removeItemAtURL:dir error:NULL];
        reply(@(done), error.localizedDescription);
    };
    [self.presenter presentViewController:vc animated:YES completion:nil];
}
@end

@interface AirView : UIViewController <WKNavigationDelegate>
@property(nonatomic,strong) WKWebView *web;
@property(nonatomic,copy) NSString *pending;
@property(nonatomic) BOOL ready;
@property(nonatomic,strong) UIButton *retry;
@end

@implementation AirView
- (UIStatusBarStyle)preferredStatusBarStyle { return UIStatusBarStyleLightContent; }
- (void)viewDidLoad {
    [super viewDidLoad];
    self.overrideUserInterfaceStyle = UIUserInterfaceStyleDark;
    self.view.backgroundColor = [UIColor colorWithRed:0.035 green:0.075 blue:0.118 alpha:1];
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];

    [config.userContentController addScriptMessageHandlerWithReply:[TailReader new] contentWorld:WKContentWorld.pageWorld name:@"airTail"];
    ShareHandler *share = [ShareHandler new];
    share.presenter = self;
    [config.userContentController addScriptMessageHandlerWithReply:share contentWorld:WKContentWorld.pageWorld name:@"airShare"];
    self.web = [[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
    self.web.navigationDelegate = self;
    self.web.opaque = NO;
    self.web.backgroundColor = self.view.backgroundColor;
    self.web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    self.web.translatesAutoresizingMaskIntoConstraints = NO;
    [self.view addSubview:self.web];
    UILayoutGuide *safe = self.view.safeAreaLayoutGuide;
    [NSLayoutConstraint activateConstraints:@[
        [self.web.topAnchor constraintEqualToAnchor:safe.topAnchor],
        [self.web.bottomAnchor constraintEqualToAnchor:safe.bottomAnchor],
        [self.web.leadingAnchor constraintEqualToAnchor:safe.leadingAnchor],
        [self.web.trailingAnchor constraintEqualToAnchor:safe.trailingAnchor]
    ]];
    self.retry = [UIButton buttonWithType:UIButtonTypeSystem];
    [self.retry setTitle:@"AirDex couldn’t open. Tap to retry." forState:UIControlStateNormal];
    self.retry.tintColor = UIColor.systemOrangeColor;
    [self.retry addTarget:self action:@selector(start) forControlEvents:UIControlEventTouchUpInside];
    self.retry.translatesAutoresizingMaskIntoConstraints = NO;
    [self.view addSubview:self.retry];
    [NSLayoutConstraint activateConstraints:@[
        [self.retry.centerXAnchor constraintEqualToAnchor:safe.centerXAnchor],
        [self.retry.centerYAnchor constraintEqualToAnchor:safe.centerYAnchor]
    ]];
    [self start];
}
- (void)start {
    self.ready = NO;
    NSURL *url = entry();
    self.retry.hidden = url != nil;
    if (!url) return;
    [self.web loadFileURL:url allowingReadAccessToURL:url];
    [NSObject cancelPreviousPerformRequestsWithTarget:self selector:@selector(loadFailed) object:nil];
    [self performSelector:@selector(loadFailed) withObject:nil afterDelay:12];
}
- (void)loadFailed {
    if (!self.ready) self.retry.hidden = NO;
}
- (void)webView:(WKWebView *)web didFailNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if (error.code != NSURLErrorCancelled) [self loadFailed];
}
- (void)webView:(WKWebView *)web didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if (error.code != NSURLErrorCancelled) [self loadFailed];
}
- (void)openCard:(NSURL *)url {
    if (![url.scheme isEqualToString:@"airdex"] || ![url.host isEqualToString:@"catch"]) return;
    NSUUID *uuid = [[NSUUID alloc] initWithUUIDString:url.lastPathComponent];
    if (!uuid) return;
    self.pending = uuid.UUIDString.lowercaseString;
    [self sendCard];
}
- (void)sendCard {
    if (!self.ready || !self.pending) return;
    [self.web evaluateJavaScript:[NSString stringWithFormat:@"location.hash='catch/%@';true", self.pending] completionHandler:nil];
    self.pending = nil;
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
    self.retry.hidden = YES;
    self.ready = YES;
    [self sendCard];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)web { [self start]; }
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action
 decisionHandler:(void (^)(WKNavigationActionPolicy))decision {
    decision(local(action.request.URL) ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
@end

@interface AirScene : UIResponder <UIWindowSceneDelegate>
@property(nonatomic,strong) UIWindow *window;
@end
@implementation AirScene
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    AirView *root = [AirView new];
    self.window.rootViewController = root;
    [self.window makeKeyAndVisible];
    [root openCard:options.URLContexts.anyObject.URL];
}
- (void)scene:(UIScene *)scene openURLContexts:(NSSet<UIOpenURLContext *> *)contexts {
    [(AirView *)self.window.rootViewController openCard:contexts.anyObject.URL];
}
@end

@interface AirApp : UIResponder <UIApplicationDelegate>
@end
@implementation AirApp
@end
int main(int argc, char **argv) {
    @autoreleasepool { return UIApplicationMain(argc, argv, nil, NSStringFromClass(AirApp.class)); }
}
